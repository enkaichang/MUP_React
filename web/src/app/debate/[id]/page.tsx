'use client';

import { useState, useEffect, useRef, use } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { getRoom, getMessages, sendMessage, endTurn, castSpectatorVote, judgeDebate, joinRoom } from '@/app/actions/debate';
import ScoreRadarChart from '@/components/ScoreRadarChart';
import PostingTermsNotice from '@/components/PostingTermsNotice';

function formatModelName(modelStr?: string) {
  if (!modelStr) return 'AI 裁判';
  if (modelStr.includes('gpt-oss')) return 'GPT-OSS 120B';
  if (modelStr.includes('nemotron')) return 'NVIDIA Nemotron 120B';
  if (modelStr.includes('gemma')) return 'Google Gemma 4 31B';
  return modelStr;
}

export default function DebateRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [room, setRoom] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [timeLeft, setTimeLeft] = useState(0); // seconds
  const [myRole, setMyRole] = useState<'pro' | 'con' | 'spectator'>('spectator');
  const [draftLoaded, setDraftLoaded] = useState(false);
  
  const [isVoted, setIsVoted] = useState(false);
  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const [isJudging, setIsJudging] = useState(false);
  const [judgeProgress, setJudgeProgress] = useState(0);
  const judgeProgressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasTriggeredJudgeRef = useRef(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isEndingTurn, setIsEndingTurn] = useState(false);
  const [isSoundEnabled, setIsSoundEnabled] = useState(false);
  const isSoundEnabledRef = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem('debate_sound_enabled');
    if (saved !== null) {
      const val = saved === 'true';
      setIsSoundEnabled(val);
      isSoundEnabledRef.current = val;
    }
  }, []);

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const supabase = createClient();

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      const roomRes = await getRoom(id);
      if (roomRes.room) {
        setRoom(roomRes.room);
        if (user) {
          if (roomRes.room.pro_user_id === user.id) setMyRole('pro');
          else if (roomRes.room.con_user_id === user.id) setMyRole('con');
        }
      }
      
      const msgRes = await getMessages(id);
      if (msgRes.messages) {
        setMessages(msgRes.messages);
      }
    }
    init();

    const roomChannel = supabase.channel(`room_${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'debate_rooms', filter: `id=eq.${id}` }, async (payload) => {
        const updated = await getRoom(id);
        if (updated.room) {
          setRoom(updated.room);
        } else {
          setRoom((prev: any) => ({ ...prev, ...payload.new }));
        }
      })
      .subscribe();

    const messageChannel = supabase.channel(`messages_${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${id}` }, (payload) => {
        setMessages(prev => {
          if (prev.find(m => m.id === payload.new.id)) return prev;
          
          if (payload.new.role !== myRole && isSoundEnabledRef.current) {
            try {
              const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
              const now = ctx.currentTime;
              const osc1 = ctx.createOscillator();
              const gain1 = ctx.createGain();
              osc1.type = 'sine';
              osc1.frequency.setValueAtTime(659.25, now);
              gain1.gain.setValueAtTime(0.15, now);
              gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
              osc1.connect(gain1);
              gain1.connect(ctx.destination);
              osc1.start(now);
              osc1.stop(now + 0.3);

              const osc2 = ctx.createOscillator();
              const gain2 = ctx.createGain();
              osc2.type = 'sine';
              osc2.frequency.setValueAtTime(987.77, now + 0.12);
              gain2.gain.setValueAtTime(0.2, now + 0.12);
              gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
              osc2.connect(gain2);
              gain2.connect(ctx.destination);
              osc2.start(now + 0.12);
              osc2.stop(now + 0.5);
            } catch (e) {}
          }
          
          return [...prev, payload.new];
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(roomChannel);
      supabase.removeChannel(messageChannel);
    };
  }, [id, supabase]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Load draft from localStorage
  useEffect(() => {
    if (!id || myRole === 'spectator') return;
    const draft = localStorage.getItem(`debate_draft_${id}_${myRole}`);
    if (draft) setMessageInput(draft);
    setDraftLoaded(true);
  }, [id, myRole]);

  // Save draft to localStorage
  useEffect(() => {
    if (!draftLoaded || !id || myRole === 'spectator') return;
    const key = `debate_draft_${id}_${myRole}`;
    if (messageInput.trim() === '') {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, messageInput);
    }
  }, [messageInput, draftLoaded, id, myRole]);

  useEffect(() => {
    if (room?.turn_end_at && room.status === 'active') {
      let refreshing = false;
      const interval = setInterval(() => {
        const end = new Date(room.turn_end_at).getTime();
        const now = Date.now();
        const remaining = Math.max(0, Math.floor((end - now) / 1000));
        setTimeLeft(remaining);
        
        // Auto-refresh room state if timer hits 0 to avoid delay
        if (remaining === 0 && !refreshing) {
          refreshing = true;
          getRoom(id).then(res => {
            if (res.room && res.room.status !== 'active') {
              setRoom(res.room);
            }
            refreshing = false;
          });
        }
      }, 200);
      return () => clearInterval(interval);
    } else {
      setTimeLeft(0);
    }
  }, [room?.turn_end_at, room?.status, id]);

  const handleSendMessage = async () => {
    if (messageInput.trim().length < 10) {
      alert("發言字數不足 (最少 10 字)");
      return;
    }
    
    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert("現在不是你的回合");
      return;
    }
    
    setIsSending(true);
    const res = await sendMessage(id, messageInput, myRole);
    setIsSending(false);
    
    if (res.error) alert(res.error);
    else {
      setMessageInput('');
      localStorage.removeItem(`debate_draft_${id}_${myRole}`);
    }
  };

  const handleEndTurn = async () => {
    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert("現在不是你的回合");
      return;
    }
    
    setIsEndingTurn(true);
    const res = await endTurn(id, myRole, room.phase);
    setIsEndingTurn(false);
    
    if (res.error) alert(res.error);
  };

  const handleVote = async (stance: 'pro' | 'con') => {
    if (isVoted) return;
    setIsVoted(true);
    const res = await castSpectatorVote(id, stance);
    if (res.error) {
      alert(res.error);
      setIsVoted(false);
    }
  };

  const handleJudge = async () => {
    if (isJudging) return;
    setIsJudging(true);
    setJudgeProgress(8);

    if (judgeProgressIntervalRef.current) {
      clearInterval(judgeProgressIntervalRef.current);
    }

    judgeProgressIntervalRef.current = setInterval(() => {
      setJudgeProgress((prev) => {
        if (prev >= 95) return prev;
        const step = Math.random() * 2 + 1;
        return Math.min(95, prev + step);
      });
    }, 100);

    const res = await judgeDebate(id);

    if (judgeProgressIntervalRef.current) {
      clearInterval(judgeProgressIntervalRef.current);
    }

    if (res?.error) {
      setIsJudging(false);
      setJudgeProgress(0);
      hasTriggeredJudgeRef.current = false;
      alert(res.error);
    } else {
      setJudgeProgress(100);
      setTimeout(() => {
        setIsJudging(false);
        if (res.result) {
          setRoom((prev: any) => ({ ...prev, judge_result: res.result, winner: res.winner, status: 'judged' }));
        }
        setIsJudgeModalOpen(true);
      }, 600);
    }
  };

  useEffect(() => {
    if (room?.status === 'completed' && !room?.judge_result && !isJudging && !hasTriggeredJudgeRef.current) {
      hasTriggeredJudgeRef.current = true;
      handleJudge();
    } else if (room?.status === 'judged' && room?.judge_result) {
      setIsJudgeModalOpen(true);
    }
  }, [room?.status, room?.judge_result]);

  const handleJoin = async (stance: 'pro' | 'con') => {
    setIsJoining(true);
    const res = await joinRoom(id, stance);
    if (res.error) {
      alert(res.error);
      setIsJoining(false);
    } else {
      // Refresh room
      const roomRes = await getRoom(id);
      if (roomRes.room) {
        setRoom(roomRes.room);
        setMyRole(stance);
      }
      setIsJoining(false);
    }
  };

  const handleCopyCode = () => {
    if (room?.invite_code) {
      navigator.clipboard.writeText(room.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleShareLink = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: '辯論房間', url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const toggleSound = () => {
    const nextState = !isSoundEnabled;
    setIsSoundEnabled(nextState);
    isSoundEnabledRef.current = nextState;
    localStorage.setItem('debate_sound_enabled', String(nextState));
    if (nextState) {
      try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(659.25, now);
        gain1.gain.setValueAtTime(0.15, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.3);
      } catch (e) {}
    }
  };

  if (!room) return <div className="p-20 text-center text-muted-foreground">載入中...</div>;

  const currentTurn = room.current_turn;
  const phase = room.phase;
  const proVotes = room.spectator_pro_votes || 0;
  const conVotes = room.spectator_con_votes || 0;

  return (
    <div className="flex-grow w-full max-w-[100rem] mx-auto px-4 sm:px-6 md:px-12 py-6 md:py-10 h-[calc(100dvh-73px)] md:h-auto md:min-h-screen font-sans flex flex-col overflow-hidden md:overflow-visible">
      {/* Header */}
      <div className="mb-6 flex-shrink-0">
        <div className="flex items-center justify-between mb-6">
          <Link href="/debate" className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-2 text-sm font-bold tracking-widest uppercase">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            <span className="hidden sm:inline">返回大廳</span>
          </Link>
          <div className="flex items-center gap-3">
            <button onClick={toggleSound} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center gap-2 px-4 py-2 text-sm rounded-full transition-colors shadow-sm">
              {isSoundEnabled ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" /></svg>
              )}
              <span className="hidden sm:inline">音效: {isSoundEnabled ? '開' : '關'}</span>
            </button>
            <button onClick={handleShareLink} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center gap-2 px-4 py-2 text-sm rounded-full transition-colors shadow-sm">
              {copiedLink ? (
                <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
              )}
              <span className="hidden sm:inline">{copiedLink ? '已複製' : '分享'}</span>
            </button>
            <button onClick={handleCopyCode} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center gap-2 px-4 py-2 text-sm rounded-full transition-colors shadow-sm">
              {copiedCode ? (
                <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
              )}
              <span className="hidden sm:inline">{copiedCode ? '已複製' : `邀請碼: ${room.invite_code}`}</span>
            </button>
          </div>
        </div>

        <div className="bg-background dark:bg-[#111111] p-6 md:p-10 rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm transition-all duration-500 hover:shadow-xl hidden md:block">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div className="min-w-0">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 辯論主題</span>
              </div>
              <div className="flex items-center gap-4 mb-2">
                <h1 className="text-3xl md:text-5xl font-bold tracking-tighter text-foreground font-display truncate flex items-center gap-3">
                  {room.custom_topic_title || room.title}
                </h1>
                {myRole !== 'spectator' && (
                  <span className="bg-primary/10 border border-primary/20 text-primary px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest whitespace-nowrap">你是{myRole === 'pro' ? '正方' : '反方'}</span>
                )}
              </div>
              <p className="text-base text-muted-foreground mt-2 font-medium max-w-3xl">{room.description}</p>
            </div>
            <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase border ${room.status === 'active' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700'}`}>
              <svg className={`w-3 h-3 ${room.status === 'active' ? 'animate-pulse' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
              {room.status === 'active' ? '進行中' : room.status === 'waiting' ? '等待中' : '已結束'}
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800 flex items-center justify-center gap-6 flex-wrap">
            <div className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-bold transition-colors border ${phase === 'opening' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
              申論
            </div>
            <svg className="w-5 h-5 text-gray-300 dark:text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-bold transition-colors border ${phase === 'cross_exam' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
              質詢
            </div>
            <svg className="w-5 h-5 text-gray-300 dark:text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-bold transition-colors border ${phase === 'closing' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              結論
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-10 min-h-0 md:pb-[100px] overflow-hidden md:overflow-visible flex-col md:grid">
        {/* Chat Area */}
        <div className="lg:col-span-8 flex flex-col flex-1 min-h-[50vh] md:h-[700px] lg:h-[800px] bg-background dark:bg-[#111111] rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-all duration-500 hover:shadow-xl relative">
          <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 custom-scrollbar pb-[140px] md:pb-8">
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'system' ? 'items-center' : msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                {msg.role === 'system' ? (
                  <div className="bg-muted border border-gray-200 dark:border-gray-800 text-muted-foreground text-[10px] tracking-widest uppercase font-bold px-6 py-2 rounded-full">
                    {msg.content}
                  </div>
                ) : (
                  <div className={`max-w-[85%] md:max-w-[75%] flex flex-col ${msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                    <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-2 px-2">{msg.role === 'pro' ? '正方' : '反方'}</span>
                    <div className={`px-6 py-4 text-sm md:text-base leading-relaxed shadow-sm ${
                      msg.role === 'pro' 
                        ? 'bg-primary text-white rounded-3xl rounded-tr-sm' 
                        : 'bg-muted text-foreground rounded-3xl rounded-tl-sm border border-gray-200 dark:border-gray-800'
                    }`}>
                      {msg.content}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          
          {/* Input Area */}
          <div className="bg-background dark:bg-[#111111] border-t border-gray-200 dark:border-gray-800 p-4 md:p-8 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-8 shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.1)] shrink-0 z-[100] fixed bottom-0 left-0 right-0 w-full md:absolute md:bottom-0">
            <div className="flex gap-2 md:gap-4 items-end max-w-[100rem] mx-auto px-2 md:px-0">
              <textarea 
                value={messageInput}
                onChange={e => setMessageInput(e.target.value)}
                placeholder="輸入你的辯論發言..."
                className="flex-1 bg-muted border border-gray-200 dark:border-gray-700 rounded-2xl outline-none resize-none px-4 py-3 md:px-6 md:py-4 text-sm md:text-base font-medium text-foreground placeholder:text-muted-foreground min-h-[50px] md:min-h-[60px] max-h-[120px] md:max-h-[140px] focus:border-primary focus:ring-1 focus:ring-primary transition-all disabled:opacity-50"
                rows={1}
                disabled={myRole === 'spectator' || currentTurn !== myRole || isSending}
              />
              <button 
                onClick={handleSendMessage}
                disabled={myRole === 'spectator' || currentTurn !== myRole || isSending}
                className="bg-primary hover:bg-primary/90 text-white w-14 h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center flex-shrink-0 transition-transform shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:bg-muted disabled:text-muted-foreground"
              >
                {isSending ? (
                  <div className="w-5 h-5 md:w-6 md:h-6 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                )}
              </button>
              <button 
                onClick={handleEndTurn}
                disabled={myRole === 'spectator' || currentTurn !== myRole || room?.phase !== 'cross_exam' || isEndingTurn}
                className="bg-background hover:bg-muted text-foreground font-bold px-4 md:px-6 h-14 md:h-16 rounded-full flex items-center justify-center gap-1 md:gap-2 flex-shrink-0 text-sm transition-colors border border-gray-200 dark:border-gray-700 disabled:opacity-50"
              >
                {isEndingTurn ? (
                  <><div className="w-4 h-4 md:w-5 md:h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> <span className="hidden md:inline">處理中...</span></>
                ) : (
                  <><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg> <span className="hidden md:inline">結束回合</span></>
                )}
              </button>
            </div>
            <div className="flex justify-between items-center px-2 mt-3 text-xs font-bold text-muted-foreground">
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                最少 10 字
              </span>
              <span className={messageInput.length >= 10 ? 'text-primary' : ''}>{messageInput.length} 字</span>
            </div>
            <div className="px-2 mt-2 pt-2 border-t border-gray-100 dark:border-gray-800">
              <PostingTermsNotice variant="minimal" />
            </div>
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="lg:col-span-4 flex flex-col gap-6 md:gap-8 min-h-0 overflow-y-auto custom-scrollbar pb-[140px] md:pb-0 hidden md:flex">
          {/* Players Info */}
          <div className="bg-background dark:bg-[#111111] p-6 md:p-10 rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm transition-all duration-500 hover:shadow-xl">
            <h3 className="text-2xl font-bold tracking-tighter text-foreground font-display mb-6 md:mb-8 flex items-center gap-3">
              <svg className="w-6 h-6 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              辯論者
            </h3>
            
            <div className="flex flex-col gap-4">
              <div className={`flex items-center gap-4 p-5 rounded-3xl transition-all border ${currentTurn === 'pro' ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/50' : 'bg-muted/30 border-gray-200 dark:border-gray-800'}`}>
                {room.pro_avatar_type === 'google' && room.pro_avatar_url ? (
                  <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-14 h-14 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700" />
                ) : room.pro_avatar_type === 'character' || room.pro_avatar_type === 'emoji' ? (
                  <div className="w-14 h-14 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-display font-bold text-xl">{room.pro_avatar_value}</div>
                ) : room.pro_avatar_url && room.pro_avatar_type === 'default' ? (
                  <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-14 h-14 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-white font-display font-bold text-xl">{room.pro_username ? room.pro_username.charAt(0).toUpperCase() : '正'}</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-base text-foreground">{room.pro_username || '等待加入...'}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-1">贊成</p>
                </div>
                {room.status === 'waiting' && !room.pro_user_id && myRole === 'spectator' ? (
                  <button 
                    onClick={() => handleJoin('pro')}
                    disabled={isJoining}
                    className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-full hover:bg-primary/90 transition-colors flex-shrink-0"
                  >
                    {isJoining ? '加入中...' : '加入正方'}
                  </button>
                ) : currentTurn === 'pro' ? (
                  <svg className="w-6 h-6 text-primary animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                ) : null}
              </div>
              
              <div className="text-center text-[10px] font-bold text-muted-foreground uppercase tracking-[0.4em] py-2">VS</div>
              
              <div className={`flex items-center gap-4 p-5 rounded-3xl transition-all border ${currentTurn === 'con' ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/50' : 'bg-muted/30 border-gray-200 dark:border-gray-800'}`}>
                {room.con_avatar_type === 'google' && room.con_avatar_url ? (
                  <img src={room.con_avatar_url} alt="Con Avatar" className="w-14 h-14 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700" />
                ) : room.con_avatar_type === 'character' || room.con_avatar_type === 'emoji' ? (
                  <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-300 font-display font-bold text-xl">{room.con_avatar_value}</div>
                ) : room.con_avatar_url && room.con_avatar_type === 'default' ? (
                  <img src={room.con_avatar_url} alt="Con Avatar" className="w-14 h-14 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-gray-600 dark:bg-gray-700 flex items-center justify-center text-white font-display font-bold text-xl">{room.con_username ? room.con_username.charAt(0).toUpperCase() : '反'}</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-base text-foreground">{room.con_username || '等待加入...'}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-1">反對</p>
                </div>
                {room.status === 'waiting' && !room.con_user_id && myRole === 'spectator' ? (
                  <button 
                    onClick={() => handleJoin('con')}
                    disabled={isJoining}
                    className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold rounded-full transition-colors flex-shrink-0"
                  >
                    {isJoining ? '加入中...' : '加入反方'}
                  </button>
                ) : currentTurn === 'con' ? (
                  <svg className="w-6 h-6 text-primary animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                ) : null}
              </div>
            </div>
            
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800">
              <div className="flex justify-between items-center mb-4">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">發言剩餘時間</span>
                <span className="text-3xl font-mono font-bold text-primary">{Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}</span>
              </div>
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-1000 linear" style={{ width: `${(timeLeft / 210) * 100}%` }}></div>
              </div>
            </div>
          </div>

          {/* Spectators & Voting */}
          <div className="bg-background dark:bg-[#111111] p-6 md:p-10 rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm flex-1 transition-all duration-500 hover:shadow-xl">
            <h3 className="text-2xl font-bold tracking-tighter text-foreground font-display mb-6 md:mb-8 flex items-center gap-3">
              <svg className="w-6 h-6 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              觀眾風向
            </h3>
            
            <div className="mb-8">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[10px] font-bold text-primary uppercase tracking-widest">正方 {proVotes} 票</span>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">反方 {conVotes} 票</span>
              </div>
              <div className="w-full h-3 bg-muted rounded-full overflow-hidden flex">
                <div className="h-full bg-primary transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (proVotes / (proVotes + conVotes)) * 100}%` }}></div>
                <div className="h-full bg-gray-400 transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (conVotes / (proVotes + conVotes)) * 100}%` }}></div>
              </div>
            </div>
            
            <div className="flex gap-4">
              <button 
                onClick={() => handleVote('pro')}
                disabled={isVoted || myRole !== 'spectator'}
                className="flex-1 bg-primary/10 hover:bg-primary/20 text-primary font-bold py-4 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border border-primary/20 disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
                支持正方
              </button>
              <button 
                onClick={() => handleVote('con')}
                disabled={isVoted || myRole !== 'spectator'}
                className="flex-1 bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-muted-foreground font-bold py-4 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border border-gray-200 dark:border-gray-700 disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
                支持反方
              </button>
            </div>
            
            {/* AI Judge Scoring Progress Bar */}
            {(isJudging || (room.status === 'completed' && !room.judge_result)) && (
              <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800 animate-in fade-in">
                <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-3xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-sm font-bold text-foreground">AI 裁判評分中...</span>
                    </div>
                    <span className="text-sm font-mono font-bold text-primary">{Math.round(judgeProgress)}%</span>
                  </div>
                  <div className="w-full h-3 bg-muted rounded-full overflow-hidden mb-3">
                    <div 
                      className="h-full bg-primary rounded-full transition-all duration-150 ease-linear" 
                      style={{ width: `${judgeProgress}%` }}
                    ></div>
                  </div>
                  <div className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                    <span className="animate-in fade-in zoom-in slide-in-from-bottom-2 duration-300">
                      {judgeProgress < 30 && "正在整理雙方申論、質詢與結論紀錄..."}
                      {judgeProgress >= 30 && judgeProgress < 70 && "AI 裁判正進行多面向嚴謹評比..."}
                      {judgeProgress >= 70 && judgeProgress < 95 && "計算最終得分與撰寫評審講評中..."}
                      {judgeProgress >= 95 && "評分完成！即將顯示結果..."}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* View Judge Result Button */}
            {room.status === 'judged' && !isJudging && (
              <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800">
                <button 
                  onClick={() => setIsJudgeModalOpen(true)}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-4 rounded-full text-sm transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg> 查看 AI 裁判結果
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Judge Modal */}
      {isJudgeModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background dark:bg-[#111111] rounded-[2.5rem] shadow-2xl max-w-xl w-full p-8 md:p-12 border border-gray-200 dark:border-gray-800 relative animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button 
              onClick={() => setIsJudgeModalOpen(false)} 
              className="absolute top-8 right-8 text-muted-foreground hover:text-foreground transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            
            <h3 className="text-3xl font-bold tracking-tighter text-foreground font-display mb-8 flex items-center gap-3">
              <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>
            
            {room?.judge_result ? (
                <>
                  <div className="text-center mb-10">
                    <div className="inline-block px-8 py-3 bg-primary text-white rounded-full text-xl font-bold mb-4 shadow-lg border border-primary/20">
                        {room.judge_result.winner === 'pro' ? '🏆 正方 獲勝' : room.judge_result.winner === 'con' ? '🏆 反方 獲勝' : '🤝 平手'}
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-muted-foreground">
                      {room.judge_result?.model ? `${formatModelName(room.judge_result.model)} 裁判判定` : 'AI 裁判一致判定'}
                    </div>
                  </div>
                  
                  <div className="mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150 fill-mode-both">
                    <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                      <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                      AI 評審講評
                    </h4>
                    <div className="bg-muted rounded-3xl p-6 text-sm md:text-base leading-relaxed text-foreground border border-gray-200 dark:border-gray-800 whitespace-pre-wrap">
                      {room.judge_result.reasoning}
                    </div>
                  </div>

                  {room.judge_result.scores && (
                      <div className="mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-300 fill-mode-both">
                         <ScoreRadarChart
                           scores={room.judge_result.scores}
                           proName={room.pro_username ? `正方 (${room.pro_username})` : '正方'}
                           conName={room.con_username ? `反方 (${room.con_username})` : '反方'}
                         />
                      </div>
                  )}
                </>
            ) : (
                <div className="text-center py-12 text-muted-foreground">載入評分結果中...</div>
            )}
            
            <div className="pt-8 border-t border-gray-200 dark:border-gray-800 mt-4">
              <div className="flex items-center gap-3 mb-4">
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em]">觀眾票選獎</h4>
                <span className="px-4 py-1 bg-primary/10 text-primary border border-primary/20 rounded-full text-[10px] font-bold uppercase tracking-widest">
                  {proVotes >= conVotes ? '正方' : '反方'}
                </span>
              </div>
              <div className="text-sm font-medium text-muted-foreground">
                正方獲得 {proVotes} 票，反方獲得 {conVotes} 票
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
