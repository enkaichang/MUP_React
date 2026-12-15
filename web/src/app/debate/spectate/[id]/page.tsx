'use client';

import { useState, useEffect, useRef, use } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  getRoom,
  getMessages,
  castSpectatorVote,
  type DebateRoomData,
  type DebateMessageData,
} from '@/app/actions/debate';
import ScoreRadarChart from '@/components/ScoreRadarChart';

function formatModelName(modelStr?: string) {
  if (!modelStr) return 'AI 裁判';
  if (modelStr.includes('gpt-oss')) return 'GPT-OSS 120B';
  if (modelStr.includes('nemotron')) return 'NVIDIA Nemotron 120B';
  if (modelStr.includes('gemma')) return 'Google Gemma 4 31B';
  return modelStr;
}

export default function DebateSpectateRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [room, setRoom] = useState<DebateRoomData | null>(null);
  const [messages, setMessages] = useState<DebateMessageData[]>([]);
  const [currentTurn, setCurrentTurn] = useState<'pro' | 'con' | null>(null);
  
  const [proVotes, setProVotes] = useState(0);
  const [conVotes, setConVotes] = useState(0);
  const [spectators] = useState(12);
  const [isVoted, setIsVoted] = useState(false);
  const [showVoteFeedback, setShowVoteFeedback] = useState(false);

  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const hasAutoOpenedJudgeRef = useRef(false);
  
  // Floating reactions
  const [reactions, setReactions] = useState<{id: number, emoji: string, left: number}[]>([]);
  const reactionIdCounter = useRef(0);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const supabase = createClient();

  useEffect(() => {
    async function init() {
      const roomRes = await getRoom(id);
      if (roomRes.room) {
        setRoom(roomRes.room);
        setCurrentTurn(roomRes.room.current_turn);
        setProVotes(roomRes.room.spectator_pro_votes || 0);
        setConVotes(roomRes.room.spectator_con_votes || 0);
      }
      
      const msgRes = await getMessages(id);
      if (msgRes.messages) {
        setMessages(msgRes.messages);
      }
    }
    init();

    const channel = supabase
      .channel(`room:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${id}` }, (payload) => {
         const newMessage = payload.new as DebateMessageData;
         setMessages(prev => (prev.some(m => m.id === newMessage.id) ? prev : [...prev, newMessage]));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'debate_rooms', filter: `id=eq.${id}` }, async (payload) => {
         const updated = await getRoom(id);
         const newRoom = updated.room ? updated.room : (payload.new as DebateRoomData);
         setRoom(newRoom);
         setCurrentTurn(newRoom.current_turn);
         setProVotes(newRoom.spectator_pro_votes || 0);
         setConVotes(newRoom.spectator_con_votes || 0);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, supabase]);

  useEffect(() => {
    if (room?.judge_result && !hasAutoOpenedJudgeRef.current) {
      hasAutoOpenedJudgeRef.current = true;
      const timer = setTimeout(() => {
        setIsJudgeModalOpen(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [room?.judge_result]);

  const handleVote = async (stance: 'pro' | 'con') => {
    if (isVoted) return;
    setIsVoted(true);
    const res = await castSpectatorVote(id, stance);
    if (res.error) {
      alert(res.error);
      setIsVoted(false);
    } else {
      if ('spectator_pro_votes' in res) {
        setProVotes(res.spectator_pro_votes);
        setConVotes(res.spectator_con_votes);
      }
      setShowVoteFeedback(true);
      setTimeout(() => setShowVoteFeedback(false), 3000);
    }
  };

  const sendReaction = (emoji: string) => {
    const newId = reactionIdCounter.current++;
    const left = Math.random() * 80 + 10; // 10% to 90%
    setReactions(prev => [...prev, { id: newId, emoji, left }]);
    
    // Remove after animation (usually 2s)
    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== newId));
    }, 2000);
  };

  const totalVotes = proVotes + conVotes;
  const proPercent = totalVotes > 0 ? (proVotes / totalVotes) * 100 : 50;
  const conPercent = totalVotes > 0 ? (conVotes / totalVotes) * 100 : 50;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 md:px-6 py-3 md:py-6 h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black font-sans flex flex-col relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 md:py-3 flex-shrink-0 mb-3 md:mb-4 bg-white dark:bg-zinc-900 px-3 sm:px-4 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Link href="/debate/spectate" aria-label="返回旁觀列表" className="text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center min-w-[44px] min-h-[44px] -ml-2 flex-shrink-0">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </Link>
          <span className="text-xs font-bold bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 px-2.5 py-1 rounded-full hidden sm:inline-block truncate max-w-[110px] md:max-w-[180px]">議題 #{id}</span>
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex-shrink-0">
            <svg className="w-3 h-3 animate-pulse" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
            <span className="hidden sm:inline">進行中</span>
          </span>
          {room?.judge_result && (
            <button
              onClick={() => setIsJudgeModalOpen(true)}
              className="px-3 min-h-[36px] sm:min-h-[40px] rounded-full text-xs font-bold bg-primary text-white hover:bg-primary/90 transition-colors shrink-0"
            >
              裁判結果
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3 text-sm min-w-0 max-w-full flex-1 sm:flex-initial justify-end">
          <div className={`flex items-center gap-1.5 min-w-0 p-1 sm:p-1.5 rounded-full transition-colors ${currentTurn === 'pro' ? 'bg-blue-50 dark:bg-blue-900/20 pr-2.5 sm:pr-4' : ''}`}>
            <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-black flex-shrink-0">
               {room?.pro_avatar_type === 'google' && room?.pro_avatar_url ? (
                 <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-full h-full rounded-full object-cover" />
               ) : room?.pro_avatar_type === 'character' || room?.pro_avatar_type === 'emoji' ? (
                 <span className="text-white text-xs">{room.pro_avatar_value}</span>
               ) : room?.pro_avatar_url && room?.pro_avatar_type === 'default' ? (
                 <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-full h-full rounded-full object-cover" />
               ) : (
                 <>{room?.pro_username ? room.pro_username.charAt(0).toUpperCase() : '正'}</>
               )}
            </div>
            <span className={`font-bold text-gray-900 dark:text-white text-xs sm:text-sm md:text-base truncate max-w-[72px] sm:max-w-[140px] md:max-w-none ${currentTurn === 'pro' ? 'text-blue-700 dark:text-blue-400' : ''}`}>{room?.pro_username || '正方'}</span>
            {currentTurn === 'pro' && (
              <svg className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-pulse hidden sm:block shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            )}
          </div>
          <span className="text-gray-300 dark:text-zinc-700 text-xs font-black uppercase tracking-widest hidden sm:inline px-1 shrink-0">VS</span>
          <span className="text-gray-300 dark:text-zinc-700 text-xs font-black uppercase sm:hidden px-0.5 shrink-0">vs</span>
          <div className={`flex items-center gap-1.5 min-w-0 p-1 sm:p-1.5 rounded-full transition-colors ${currentTurn === 'con' ? 'bg-gray-100 dark:bg-zinc-800 pr-2.5 sm:pr-4' : ''}`}>
            <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-gray-600 flex items-center justify-center text-white text-xs font-black flex-shrink-0">
               {room?.con_avatar_type === 'google' && room?.con_avatar_url ? (
                 <img src={room.con_avatar_url} alt="Con Avatar" className="w-full h-full rounded-full object-cover" />
               ) : room?.con_avatar_type === 'character' || room?.con_avatar_type === 'emoji' ? (
                 <span className="text-white text-xs">{room.con_avatar_value}</span>
               ) : room?.con_avatar_url && room?.con_avatar_type === 'default' ? (
                 <img src={room.con_avatar_url} alt="Con Avatar" className="w-full h-full rounded-full object-cover" />
               ) : (
                 <>{room?.con_username ? room.con_username.charAt(0).toUpperCase() : '反'}</>
               )}
            </div>
            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm md:text-base truncate max-w-[72px] sm:max-w-[140px] md:max-w-none">{room?.con_username || '反方'}</span>
            {currentTurn === 'con' && (
              <svg className="w-4 h-4 text-gray-600 dark:text-gray-400 animate-pulse hidden sm:block shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            )}
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-zinc-900 rounded-2xl md:rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm relative overflow-hidden">
        <div ref={chatContainerRef} className="flex-1 min-h-0 overflow-y-auto p-3.5 md:p-6 space-y-4 custom-scrollbar">
          {messages.map(msg => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'system' ? 'items-center' : msg.role === 'pro' ? 'items-start' : 'items-end'}`}>
              {msg.role === 'system' ? (
                <div className="bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 text-xs font-bold px-4 py-1.5 rounded-full text-center break-words max-w-full">
                  {msg.content}
                </div>
              ) : (
                <div className={`max-w-[85%] md:max-w-[75%] flex flex-col ${msg.role === 'pro' ? 'items-start' : 'items-end'}`}>
                  <span className="text-xs font-bold text-gray-500 mb-1 px-1">{msg.role === 'pro' ? '正方' : '反方'}</span>
                  <div className={`px-4 py-3 text-sm md:text-base leading-relaxed shadow-sm break-words ${
                    msg.role === 'pro' 
                      ? 'bg-blue-50 dark:bg-blue-900/20 text-gray-900 dark:text-white rounded-2xl rounded-tl-sm border border-blue-100 dark:border-blue-900/30' 
                      : 'bg-gray-50 dark:bg-zinc-800 text-gray-900 dark:text-white rounded-2xl rounded-tr-sm border border-gray-200 dark:border-zinc-700'
                  }`}>
                    {msg.content}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Floating Reactions Overlay */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map(r => (
          <div 
            key={r.id} 
            className="absolute bottom-24 text-3xl md:text-4xl animate-float-up"
            style={{ left: `${r.left}%` }}
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Bottom Bar */}
      <div className="shrink-0 mt-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-3 md:p-4 shadow-sm pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
            <span className="text-xs md:text-sm font-bold text-blue-600">正方 {proVotes}票</span>
            <span className="text-xs md:text-sm text-gray-500 font-bold flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              {spectators} 人旁觀
            </span>
            <span className="text-xs md:text-sm font-bold text-gray-600 dark:text-gray-400">反方 {conVotes}票</span>
          </div>
          
          <div className="w-full h-2.5 md:h-4 bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden flex mb-2.5">
            <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${proPercent}%` }}></div>
            <div className="h-full bg-gray-500 transition-all duration-500" style={{ width: `${conPercent}%` }}></div>
          </div>
          
          <div className="flex flex-row gap-2">
            <button 
              onClick={() => handleVote('pro')}
              disabled={isVoted}
              className="flex-1 text-xs md:text-sm min-h-[44px] py-2 px-3 flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all duration-300 border border-blue-600 text-blue-600 hover:bg-blue-600 hover:text-white disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-blue-600"
            >
              <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
              <span className="hidden sm:inline">支持正方</span>
              <span className="sm:hidden">正方</span>
            </button>
            <button 
              onClick={() => handleVote('con')}
              disabled={isVoted}
              className="flex-1 text-xs md:text-sm min-h-[44px] py-2 px-3 flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all duration-300 border border-gray-600 text-gray-600 hover:bg-gray-600 hover:text-white dark:border-gray-400 dark:text-gray-400 dark:hover:bg-gray-600 dark:hover:text-white disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-gray-600 dark:disabled:hover:text-gray-400"
            >
              <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
              <span className="hidden sm:inline">支持反方</span>
              <span className="sm:hidden">反方</span>
            </button>
          </div>
          
          {showVoteFeedback && (
            <div className="text-center text-xs text-blue-600 dark:text-blue-400 mt-2 font-bold animate-in fade-in flex items-center justify-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              已投票
            </div>
          )}

          {/* Live Reactions */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 mt-2.5 pt-2.5 border-t border-gray-100 dark:border-zinc-800 flex-wrap">
            <span className="text-xs text-gray-500 font-bold hidden sm:inline">即時反應：</span>
            <button onClick={() => sendReaction('👍')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-blue-50 dark:bg-zinc-800 dark:hover:bg-blue-900/30 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">👍 認同</button>
            <button onClick={() => sendReaction('👏')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-blue-50 dark:bg-zinc-800 dark:hover:bg-blue-900/30 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">👏 精彩</button>
            <button onClick={() => sendReaction('🎯')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-blue-50 dark:bg-zinc-800 dark:hover:bg-blue-900/30 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">🎯 命中</button>
            <button onClick={() => sendReaction('🔥')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-blue-50 dark:bg-zinc-800 dark:hover:bg-blue-900/30 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">🔥 火力</button>
          </div>
        </div>
      </div>
      {/* Judge Modal */}
      {room?.judge_result && isJudgeModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 animate-in fade-in">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl max-w-lg w-full p-5 sm:p-8 border border-gray-200 dark:border-zinc-800 relative animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto">
            <button
              onClick={() => setIsJudgeModalOpen(false)}
              aria-label="關閉裁判結果"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-6 flex items-center gap-2 pr-10">
              <svg className="w-8 h-8 text-indigo-600 dark:text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>
            
            <div className="text-center mb-8">
              <div className="inline-block px-6 py-2 bg-yellow-100 text-yellow-600 rounded-full text-lg font-black mb-2 shadow-sm border border-yellow-200">
                  {room.judge_result.winner === 'pro' ? '🏆 正方 獲勝' : room.judge_result.winner === 'con' ? '🏆 反方 獲勝' : '🤝 平手'}
              </div>
              <div className="text-sm font-bold text-gray-500">
                {room.judge_result?.model ? `${formatModelName(room.judge_result.model)} 裁判判定` : 'AI 裁判一致判定'}
              </div>
            </div>
            
            <div className="mb-6">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                AI 評審講評
              </h4>
              <div className="bg-gray-50 dark:bg-zinc-800 rounded-2xl p-4 sm:p-5 text-sm leading-relaxed text-gray-700 dark:text-gray-300 font-medium border border-gray-200 dark:border-zinc-700 whitespace-pre-wrap break-words">
                {room.judge_result.reasoning}
              </div>
            </div>

            {room.judge_result.scores && (
                <div className="mb-6">
                   <ScoreRadarChart
                     scores={room.judge_result.scores}
                     proName={room.pro_username ? `正方 (${room.pro_username})` : '正方'}
                     conName={room.con_username ? `反方 (${room.con_username})` : '反方'}
                   />
                </div>
            )}
            
            <div className="pt-6 border-t border-gray-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 mb-3">
                <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest">觀眾票選</h4>
              </div>
              <div className="text-sm font-medium text-gray-500">
                正方獲得 {proVotes} 票，反方獲得 {conVotes} 票
              </div>
            </div>
            
            <button 
              onClick={() => setIsJudgeModalOpen(false)} 
              className="mt-6 w-full min-h-[44px] py-3 bg-gray-100 dark:bg-zinc-800 text-gray-900 dark:text-white rounded-xl font-bold hover:bg-gray-200 dark:hover:bg-zinc-700 transition-colors"
            >
              關閉
            </button>
          </div>
        </div>
      )}


      <style jsx global>{`
        @keyframes floatUp {
          0% { transform: translateY(0) scale(1); opacity: 1; }
          100% { transform: translateY(-200px) scale(1.5); opacity: 0; }
        }
        .animate-float-up {
          animation: floatUp 2s cubic-bezier(0.1, 0.8, 0.3, 1) forwards;
        }
      `}</style>
    </div>
  );
}
