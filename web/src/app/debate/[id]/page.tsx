'use client';

import { useState, useEffect, useRef, use } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { getRoom, getMessages, sendMessage, endTurn, castSpectatorVote, judgeDebate } from '@/app/actions/debate';

export default function DebateRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [room, setRoom] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [timeLeft, setTimeLeft] = useState(0); // seconds
  const [myRole, setMyRole] = useState<'pro' | 'con' | 'spectator'>('spectator');
  
  const [isVoted, setIsVoted] = useState(false);
  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const [isJudging, setIsJudging] = useState(false);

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
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'debate_rooms', filter: `id=eq.${id}` }, (payload) => {
        setRoom(payload.new);
      })
      .subscribe();

    const messageChannel = supabase.channel(`messages_${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${id}` }, (payload) => {
        setMessages(prev => {
          if (prev.find(m => m.id === payload.new.id)) return prev;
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

  useEffect(() => {
    if (room?.turn_end_at && room.status === 'active') {
      const interval = setInterval(() => {
        const end = new Date(room.turn_end_at).getTime();
        const now = Date.now();
        const remaining = Math.max(0, Math.floor((end - now) / 1000));
        setTimeLeft(remaining);
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setTimeLeft(0);
    }
  }, [room?.turn_end_at, room?.status]);

  const handleSendMessage = async () => {
    if (messageInput.trim().length < 10) {
      alert("發言字數不足 (最少 10 字)");
      return;
    }
    
    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert("現在不是你的回合");
      return;
    }
    
    const res = await sendMessage(id, messageInput, myRole);
    if (res.error) alert(res.error);
    else setMessageInput('');
  };

  const handleEndTurn = async () => {
    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert("現在不是你的回合");
      return;
    }
    const res = await endTurn(id, myRole, room.phase);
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

  const handleTriggerJudge = async () => {
    setIsJudging(true);
    const res = await judgeDebate(id);
    setIsJudging(false);
    if (res?.error) {
      alert(res.error);
    } else {
      if (res.result) {
        setRoom((prev: any) => ({ ...prev, judge_result: res.result, winner: res.winner, status: 'judged' }));
      }
      setIsJudgeModalOpen(true);
    }
  };

  if (!room) return <div className="p-20 text-center">載入中...</div>;

  const currentTurn = room.current_turn;
  const phase = room.phase;
  const proVotes = room.spectator_pro_votes || 0;
  const conVotes = room.spectator_con_votes || 0;

  return (
    <div className="pt-20 md:pt-28 px-3 md:px-6 max-w-7xl mx-auto pb-4 min-h-screen bg-gray-50 dark:bg-black font-sans flex flex-col">
      {/* Header */}
      <div className="mb-4 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <Link href="/debate" className="text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1 font-bold">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            <span className="hidden sm:inline">返回大廳</span>
          </Link>
          <div className="flex items-center gap-2">
            <button className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-800 text-gray-700 dark:text-gray-300 font-bold flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-xl transition-colors shadow-sm">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
              <span className="hidden sm:inline">音效: 開</span>
            </button>
            <button className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-800 text-gray-700 dark:text-gray-300 font-bold flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-xl transition-colors shadow-sm">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
              <span className="hidden sm:inline">邀請碼: {room.invite_code}</span>
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-4 rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-2xl font-black text-gray-900 dark:text-white truncate flex items-center gap-2">
                  <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                  {room.custom_topic_title || room.title}
                </h1>
                {myRole !== 'spectator' && (
                  <span className="bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 px-3 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider">你是{myRole === 'pro' ? '正方' : '反方'}</span>
                )}
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 font-bold">{room.description}</p>
            </div>
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold ${room.status === 'active' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'}`}>
              <svg className={`w-4 h-4 ${room.status === 'active' ? 'animate-pulse' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
              {room.status === 'active' ? '進行中' : room.status === 'waiting' ? '等待中' : '已結束'}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-center gap-4 flex-wrap">
            <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${phase === 'opening' ? 'bg-blue-100 text-blue-600' : 'text-gray-400'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
              申論
            </div>
            <svg className="w-4 h-4 text-gray-300 dark:text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${phase === 'cross_exam' ? 'bg-blue-100 text-blue-600' : 'text-gray-400'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
              質詢
            </div>
            <svg className="w-4 h-4 text-gray-300 dark:text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${phase === 'closing' ? 'bg-blue-100 text-blue-600' : 'text-gray-400'}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              結論
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 min-h-0 pb-[100px] md:pb-[80px]">
        {/* Chat Area */}
        <div className="lg:col-span-8 flex flex-col min-h-0 bg-white dark:bg-zinc-900 rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm relative overflow-hidden">
          <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 custom-scrollbar">
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'system' ? 'items-center' : msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                {msg.role === 'system' ? (
                  <div className="bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 text-xs font-bold px-4 py-1.5 rounded-full">
                    {msg.content}
                  </div>
                ) : (
                  <div className={`max-w-[85%] md:max-w-[75%] flex flex-col ${msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                    <span className="text-xs font-bold text-gray-500 mb-1 px-1">{msg.role === 'pro' ? '正方' : '反方'}</span>
                    <div className={`px-4 py-3 text-sm md:text-base leading-relaxed shadow-sm ${
                      msg.role === 'pro' 
                        ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm' 
                        : 'bg-gray-100 dark:bg-zinc-800 text-gray-900 dark:text-gray-100 rounded-2xl rounded-tl-sm border border-gray-200 dark:border-zinc-700'
                    }`}>
                      {msg.content}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          
          {/* Input Area */}
          <div className="absolute bottom-0 left-0 right-0 bg-white dark:bg-zinc-900 border-t border-gray-200 dark:border-zinc-800 p-3 md:p-4 shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.1)]">
            <div className="flex gap-2 items-end">
              <textarea 
                value={messageInput}
                onChange={e => setMessageInput(e.target.value)}
                placeholder="輸入你的辯論發言..."
                className="flex-1 bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-2xl outline-none resize-none px-4 py-3 text-sm font-medium text-gray-900 dark:text-white placeholder:text-gray-400 min-h-[48px] max-h-[120px] focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                rows={1}
                disabled={myRole === 'spectator' || currentTurn !== myRole}
              />
              <button 
                onClick={handleSendMessage}
                disabled={myRole === 'spectator' || currentTurn !== myRole}
                className="bg-blue-600 hover:bg-blue-700 text-white w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 transition-transform shadow-md shadow-blue-500/20 active:scale-95 disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
              </button>
              <button 
                onClick={handleEndTurn}
                disabled={myRole === 'spectator' || currentTurn !== myRole || room?.phase !== 'cross_exam' || room?.questioner !== myRole}
                className="bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-gray-300 font-bold px-4 h-12 rounded-2xl flex items-center justify-center gap-1 flex-shrink-0 text-sm transition-colors border border-gray-200 dark:border-zinc-700 hidden md:flex disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
                結束回合
              </button>
            </div>
            <div className="flex justify-between items-center px-2 mt-2 text-xs font-bold text-gray-400">
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                最少 10 字
              </span>
              <span>{messageInput.length} 字</span>
            </div>
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="lg:col-span-4 flex flex-col gap-4 md:gap-6 min-h-0 overflow-y-auto">
          {/* Players Info */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm">
            <h3 className="text-xl font-black text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              辯論者
            </h3>
            
            <div className="flex flex-col gap-3">
              <div className={`flex items-center gap-3 p-3 rounded-2xl transition-all ${currentTurn === 'pro' ? 'bg-blue-50 dark:bg-blue-900/20 ring-1 ring-blue-500/50' : 'bg-gray-50 dark:bg-zinc-800/50'}`}>
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-black">正</div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-gray-900 dark:text-white">正方</p>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">贊成</p>
                </div>
                {currentTurn === 'pro' && (
                  <svg className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                )}
              </div>
              
              <div className="text-center text-xs font-black text-gray-300 dark:text-zinc-700 uppercase tracking-widest">VS</div>
              
              <div className={`flex items-center gap-3 p-3 rounded-2xl transition-all ${currentTurn === 'con' ? 'bg-blue-50 dark:bg-blue-900/20 ring-1 ring-blue-500/50' : 'bg-gray-50 dark:bg-zinc-800/50'}`}>
                <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-white font-black">反</div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-gray-900 dark:text-white">反方</p>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">反對</p>
                </div>
                {currentTurn === 'con' && (
                  <svg className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                )}
              </div>
            </div>
            
            <div className="mt-5 pt-5 border-t border-gray-100 dark:border-zinc-800">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">發言剩餘時間</span>
                <span className="text-lg font-mono font-black text-blue-600 dark:text-blue-400">{Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}</span>
              </div>
              <div className="w-full h-2 bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full transition-all duration-1000 linear" style={{ width: `${(timeLeft / 210) * 100}%` }}></div>
              </div>
            </div>
          </div>

          {/* Spectators & Voting */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm flex-1">
            <h3 className="text-xl font-black text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              觀眾風向
            </h3>
            
            <div className="mb-5">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-blue-600">正方 {proVotes} 票</span>
                <span className="text-xs font-bold text-gray-600">反方 {conVotes} 票</span>
              </div>
              <div className="w-full h-3 bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden flex">
                <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (proVotes / (proVotes + conVotes)) * 100}%` }}></div>
                <div className="h-full bg-gray-500 transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (conVotes / (proVotes + conVotes)) * 100}%` }}></div>
              </div>
            </div>
            
            <div className="flex gap-2">
              <button 
                onClick={() => handleVote('pro')}
                disabled={isVoted || myRole !== 'spectator'}
                className="flex-1 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-bold py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-1 border border-blue-200 dark:border-blue-800/50 disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
                支持正方
              </button>
              <button 
                onClick={() => handleVote('con')}
                disabled={isVoted || myRole !== 'spectator'}
                className="flex-1 bg-gray-50 dark:bg-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-600 dark:text-gray-300 font-bold py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-1 border border-gray-200 dark:border-zinc-700 disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
                支持反方
              </button>
            </div>
            
            {/* Judge Button */}
            {room.status === 'completed' && (
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800">
                <button 
                  onClick={handleTriggerJudge}
                  disabled={isJudging}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-sm transition-all shadow-md shadow-indigo-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isJudging ? (
                    <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> AI 裁判評分中...</>
                  ) : (
                    <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg> 呼叫 AI 裁判結算</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Judge Modal */}
      {isJudgeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl max-w-lg w-full p-8 border border-gray-200 dark:border-zinc-800 relative animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <button 
              onClick={() => setIsJudgeModalOpen(false)} 
              className="absolute top-6 right-6 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-6 flex items-center gap-2">
              <svg className="w-8 h-8 text-indigo-600 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>
            
            {room?.judge_result ? (
                <>
                  <div className="text-center mb-8">
                    <div className="inline-block px-6 py-2 bg-yellow-100 text-yellow-600 rounded-full text-lg font-black mb-2 shadow-sm border border-yellow-200">
                        {room.judge_result.winner === 'pro' ? '🏆 正方 獲勝' : room.judge_result.winner === 'con' ? '🏆 反方 獲勝' : '🤝 平手'}
                    </div>
                    <div className="text-sm font-bold text-gray-500">AI 裁判一致判定</div>
                  </div>
                  
                  <div className="mb-6">
                    <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                      AI 評審講評
                    </h4>
                    <div className="bg-gray-50 dark:bg-zinc-800 rounded-2xl p-5 text-sm leading-relaxed text-gray-700 dark:text-gray-300 font-medium border border-gray-200 dark:border-zinc-700 whitespace-pre-wrap">
                      {room.judge_result.reasoning}
                    </div>
                  </div>

                  {room.judge_result.scores && (
                      <div className="mb-6 grid grid-cols-2 gap-4">
                         <div>
                            <h5 className="font-bold text-gray-600 dark:text-gray-400 mb-2">正方分數</h5>
                            <pre className="text-xs bg-gray-100 dark:bg-zinc-800 p-2 rounded-lg overflow-x-auto">{JSON.stringify(room.judge_result.scores.pro, null, 2)}</pre>
                         </div>
                         <div>
                            <h5 className="font-bold text-gray-600 dark:text-gray-400 mb-2">反方分數</h5>
                            <pre className="text-xs bg-gray-100 dark:bg-zinc-800 p-2 rounded-lg overflow-x-auto">{JSON.stringify(room.judge_result.scores.con, null, 2)}</pre>
                         </div>
                      </div>
                  )}
                </>
            ) : (
                <div className="text-center py-8">載入評分結果中...</div>
            )}
            
            <div className="pt-6 border-t border-gray-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 mb-3">
                <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest">觀眾票選獎</h4>
                <span className="px-3 py-0.5 bg-blue-100 text-blue-600 rounded-full text-xs font-bold">正方</span>
              </div>
              <div className="text-sm font-medium text-gray-500">
                正方獲得 {proVotes} 票，反方獲得 {conVotes} 票
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
