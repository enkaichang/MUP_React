'use client';

import { useState, useEffect, useRef, use, useCallback, useMemo } from 'react';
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
  if (modelStr.includes('gemini-4-hydrogen')) return 'Gemini 4 Hydrogen';
  if (modelStr.includes('gemini-4-helium')) return 'Gemini 4 Helium';
  if (modelStr.includes('gemini-3.8-flash')) return 'Gemini 3.8 Flash';
  if (modelStr.includes('gemini-3.5-flash-lite')) return 'Gemini 3.5 Flash-Lite';
  if (modelStr.includes('gpt-oss')) return 'GPT-OSS 120B';
  if (modelStr.includes('nemotron')) return 'NVIDIA Nemotron 120B';
  if (modelStr.includes('gemma')) return 'Google Gemma 4 31B';
  return modelStr;
}

function mergeMessages(existing: DebateMessageData[], incoming: DebateMessageData[]): DebateMessageData[] {
  const byId = new Map<number, DebateMessageData>();
  for (const m of existing) {
    if (m && typeof m.id === 'number') byId.set(m.id, m);
  }
  for (const m of incoming) {
    if (m && typeof m.id === 'number') byId.set(m.id, m);
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

type ExtendedRoomData = DebateRoomData & {
  user_vote?: 'pro' | 'con' | null;
  server_now?: string;
};

function SpectateAvatar({
  stance,
  username,
  avatarUrl,
  avatarType,
  avatarValue,
}: {
  stance: 'pro' | 'con';
  username?: string;
  avatarUrl?: string;
  avatarType?: string;
  avatarValue?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmedValue = avatarValue?.trim() || '';
  const showGlyph = (avatarType === 'character' || avatarType === 'emoji') && Boolean(trimmedValue);
  const showImage = !showGlyph && Boolean(avatarUrl) && failedUrl !== avatarUrl;
  const fallbackChar = stance === 'pro' ? '正' : '反';
  const initial = username?.trim()
    ? Array.from(username.trim())[0]?.toUpperCase() || fallbackChar
    : fallbackChar;

  const containerBg =
    stance === 'pro'
      ? 'bg-primary text-white dark:text-slate-950'
      : 'bg-gray-600 text-white';

  return (
    <div className={`w-6 h-6 md:w-8 md:h-8 rounded-full ${containerBg} flex items-center justify-center text-xs font-black flex-shrink-0 overflow-hidden`}>
      {showImage ? (
        <img
          src={avatarUrl}
          alt={stance === 'pro' ? 'Pro Avatar' : 'Con Avatar'}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailedUrl(avatarUrl || null)}
          className="w-full h-full rounded-full object-cover"
        />
      ) : showGlyph ? (
        <span className="text-xs">{trimmedValue}</span>
      ) : (
        <>{initial}</>
      )}
    </div>
  );
}

export default function DebateSpectateRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [room, setRoom] = useState<ExtendedRoomData | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DebateMessageData[]>([]);

  const [userVote, setUserVote] = useState<'pro' | 'con' | null>(null);
  const [isVoting, setIsVoting] = useState(false);
  const [showVoteFeedback, setShowVoteFeedback] = useState(false);
  const [rawTimeLeft, setRawTimeLeft] = useState(0);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const hasAutoOpenedJudgeRef = useRef(false);

  // Floating reactions
  const [reactions, setReactions] = useState<{ id: number; emoji: string; left: number }[]>([]);
  const reactionIdCounter = useRef(0);
  const reactionTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const voteFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isMountedRef = useRef(true);

  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    isMountedRef.current = true;
    const reactionTimeouts = reactionTimeoutsRef.current;
    return () => {
      isMountedRef.current = false;
      reactionTimeouts.forEach((timer) => clearTimeout(timer));
      reactionTimeouts.clear();
      if (voteFeedbackTimerRef.current) {
        clearTimeout(voteFeedbackTimerRef.current);
        voteFeedbackTimerRef.current = null;
      }
    };
  }, []);

  const spawnReaction = useCallback((emoji: string) => {
    if (!isMountedRef.current) return;
    const newId = reactionIdCounter.current++;
    const left = Math.random() * 80 + 10; // 10% to 90%
    setReactions((prev) => [...prev.slice(-29), { id: newId, emoji, left }]);

    const timer = setTimeout(() => {
      reactionTimeoutsRef.current.delete(timer);
      if (!isMountedRef.current) return;
      setReactions((prev) => prev.filter((r) => r.id !== newId));
    }, 2000);
    reactionTimeoutsRef.current.add(timer);
  }, []);

  const applyRoomData = useCallback((nextRoom: ExtendedRoomData) => {
    setRoom(nextRoom);
    setRoomError(null);
    if (nextRoom.user_vote !== undefined) {
      setUserVote(nextRoom.user_vote ?? null);
    }
    if (nextRoom.server_now) {
      const parsedServerNow = Date.parse(nextRoom.server_now);
      if (Number.isFinite(parsedServerNow)) {
        setClockOffsetMs(parsedServerNow - Date.now());
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let hasSubscribedOnce = false;
    let needsResync = false;

    hasAutoOpenedJudgeRef.current = false;

    const resyncRoomAndMessages = async () => {
      try {
        const [roomRes, msgRes] = await Promise.all([getRoom(id), getMessages(id)]);
        if (cancelled) return;
        if (roomRes.room) {
          applyRoomData(roomRes.room as ExtendedRoomData);
        }
        if (msgRes.messages) {
          setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
        }
      } catch (err) {
        console.error('Spectate resyncRoomAndMessages error:', err);
      }
    };

    async function init() {
      await Promise.resolve();
      if (cancelled) return;
      setRoomError(null);
      setIsLoadingRoom(true);
      setUserVote(null);
      setIsJudgeModalOpen(false);
      setShowVoteFeedback(false);
      setMessages([]);
      try {
        const [{ data: { user } }, roomRes, msgRes] = await Promise.all([
          supabase.auth.getUser(),
          getRoom(id),
          getMessages(id),
        ]);
        if (cancelled) return;
        setCurrentUserId(user?.id ?? null);

        if (roomRes.room) {
          applyRoomData(roomRes.room as ExtendedRoomData);
        } else {
          setRoom(null);
          setRoomError(roomRes.error || '找不到該房間');
        }

        if (msgRes.messages) {
          setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
        }
      } catch {
        if (!cancelled) {
          setRoom(null);
          setRoomError('載入旁觀房間失敗，請稍後再試');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingRoom(false);
        }
      }
    }
    init();

    const ALLOWED_REACTIONS = new Set(['認同', '精彩', '命中', '火力']);
    const channel = supabase
      .channel(`spectate_room:${id}`)
      .on(
        'broadcast',
        { event: 'reaction' },
        ({ payload }) => {
          if (cancelled) return;
          const emoji = typeof payload?.emoji === 'string' ? payload.emoji : '';
          if (ALLOWED_REACTIONS.has(emoji)) {
            spawnReaction(emoji);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${id}` },
        (payload) => {
          if (cancelled) return;
          const newMessage = payload.new as DebateMessageData;
          if (!newMessage || typeof newMessage.id !== 'number') return;
          setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), [newMessage]));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'debate_rooms', filter: `id=eq.${id}` },
        async (payload) => {
          try {
            const updated = await getRoom(id);
            if (cancelled) return;
            if (updated.room) {
              applyRoomData(updated.room as ExtendedRoomData);
              return;
            }
          } catch (err) {
            console.error('Spectate debate_rooms update sync error:', err);
            if (cancelled) return;
          }
          if (payload.new) {
            const raw = payload.new as Partial<ExtendedRoomData>;
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    status: raw.status ?? prev.status,
                    current_turn: raw.current_turn !== undefined ? raw.current_turn : prev.current_turn,
                    turn_end_at: raw.turn_end_at !== undefined ? raw.turn_end_at : prev.turn_end_at,
                    phase: raw.phase !== undefined ? raw.phase : prev.phase,
                    winner: raw.winner !== undefined ? raw.winner : prev.winner,
                    pro_user_id: raw.pro_user_id !== undefined ? raw.pro_user_id : prev.pro_user_id,
                    con_user_id: raw.con_user_id !== undefined ? raw.con_user_id : prev.con_user_id,
                  }
                : prev
            );
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'debate_judgments', filter: `room_id=eq.${id}` },
        async (payload) => {
          if (cancelled) return;
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const raw = payload.new as {
              spectator_pro_votes?: number | null;
              spectator_con_votes?: number | null;
            };
            if (
              typeof raw.spectator_pro_votes === 'number' ||
              typeof raw.spectator_con_votes === 'number'
            ) {
              setRoom((prev) =>
                prev
                  ? {
                      ...prev,
                      spectator_pro_votes:
                        typeof raw.spectator_pro_votes === 'number'
                          ? raw.spectator_pro_votes
                          : prev.spectator_pro_votes,
                      spectator_con_votes:
                        typeof raw.spectator_con_votes === 'number'
                          ? raw.spectator_con_votes
                          : prev.spectator_con_votes,
                    }
                  : prev
              );
            }
          }
          try {
            const updated = await getRoom(id);
            if (cancelled) return;
            if (updated.room) {
              applyRoomData(updated.room as ExtendedRoomData);
            }
          } catch (err) {
            console.error('Spectate debate_judgments sync error:', err);
          }
        }
      )
      .subscribe((status) => {
        if (cancelled) return;
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          needsResync = true;
          if (status === 'CHANNEL_ERROR') {
            resyncRoomAndMessages();
          }
        } else if (status === 'SUBSCRIBED') {
          if (!hasSubscribedOnce) {
            hasSubscribedOnce = true;
          } else if (needsResync) {
            needsResync = false;
            resyncRoomAndMessages();
          } else {
            resyncRoomAndMessages();
          }
        }
      });

    channelRef.current = channel;

    return () => {
      cancelled = true;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [id, supabase, applyRoomData, spawnReaction]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (room?.judge_result && !hasAutoOpenedJudgeRef.current) {
      hasAutoOpenedJudgeRef.current = true;
      const timer = setTimeout(() => {
        setIsJudgeModalOpen(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [room?.judge_result]);

  // Read-only turn countdown synced via server_now clock offset + turn_end_at
  useEffect(() => {
    if (!room?.turn_end_at || room.status !== 'active') return;
    const endMs = Date.parse(room.turn_end_at);
    if (!Number.isFinite(endMs)) return;

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const remaining = Math.max(0, Math.ceil((endMs - (Date.now() + clockOffsetMs)) / 1000));
      setRawTimeLeft(remaining);
    };

    const initTimer = setTimeout(tick, 0);
    const interval = setInterval(tick, 250);
    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [room?.turn_end_at, room?.status, clockOffsetMs]);

  const myRole: 'pro' | 'con' | 'spectator' = useMemo(() => {
    if (!currentUserId || !room) return 'spectator';
    if (room.pro_user_id === currentUserId) return 'pro';
    if (room.con_user_id === currentUserId) return 'con';
    return 'spectator';
  }, [currentUserId, room]);

  const isParticipant = myRole === 'pro' || myRole === 'con';
  const isVoted = userVote !== null;

  const handleVote = async (stance: 'pro' | 'con') => {
    if (isVoted || isVoting || isParticipant) return;
    setIsVoting(true);
    try {
      const res = await castSpectatorVote(id, stance);
      if (res.error) {
        alert(res.error);
      } else {
        setUserVote(stance);
        if ('spectator_pro_votes' in res) {
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  spectator_pro_votes: res.spectator_pro_votes,
                  spectator_con_votes: res.spectator_con_votes,
                }
              : prev
          );
        }
        setShowVoteFeedback(true);
        if (voteFeedbackTimerRef.current) {
          clearTimeout(voteFeedbackTimerRef.current);
        }
        voteFeedbackTimerRef.current = setTimeout(() => {
          setShowVoteFeedback(false);
        }, 3000);
      }
    } catch {
      alert('投票失敗，請稍後再試');
    } finally {
      setIsVoting(false);
    }
  };

  const sendReaction = (emoji: string) => {
    spawnReaction(emoji);
    channelRef.current?.send({
      type: 'broadcast',
      event: 'reaction',
      payload: { emoji },
    }).catch(() => {});
  };

  if (isLoadingRoom && !room && !roomError) {
    return (
      <div className="p-20 text-center text-gray-500 dark:text-gray-400 font-bold">
        載入旁觀房間中...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-lg mx-auto my-16 px-4 text-center">
        <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-gray-200 dark:border-zinc-800 p-8 shadow-sm space-y-4">
          <h2 className="text-xl font-black text-gray-900 dark:text-white">無法進入旁觀房間</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">{roomError || '找不到該房間'}</p>
          <Link
            href="/debate/spectate"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 bg-primary hover:bg-secondary text-white text-sm font-bold rounded-full transition-colors"
          >
            返回旁觀列表
          </Link>
        </div>
      </div>
    );
  }

  const currentTurn = room.current_turn;
  const phase = room.phase;
  const timeLeft = room.turn_end_at && room.status === 'active' ? rawTimeLeft : 0;
  const proVotes = room.spectator_pro_votes || 0;
  const conVotes = room.spectator_con_votes || 0;
  const totalVotes = proVotes + conVotes;
  const proPercent = totalVotes > 0 ? (proVotes / totalVotes) * 100 : 50;
  const conPercent = totalVotes > 0 ? (conVotes / totalVotes) * 100 : 50;
  const statusLabel =
    room.status === 'active'
      ? '進行中'
      : room.status === 'waiting'
      ? '等待中'
      : room.status === 'judging'
      ? '評分中'
      : room.status === 'cancelled'
      ? '已取消'
      : '已結束';

  return (
    <div className="w-full max-w-7xl mx-auto px-3 md:px-6 py-3 md:py-6 h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black font-sans flex flex-col relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-2 py-2 md:py-3 flex-shrink-0 mb-3 md:mb-4 bg-white dark:bg-zinc-900 px-3 sm:px-4 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link href="/debate/spectate" aria-label="返回旁觀列表" className="text-gray-500 hover:text-primary transition-colors flex items-center justify-center min-w-[44px] min-h-[44px] -ml-2 flex-shrink-0">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            </Link>
            <span className="text-xs font-bold bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 px-2.5 py-1 rounded-full hidden sm:inline-block truncate max-w-[140px] md:max-w-[220px]">
              {room.custom_topic_title || `議題 #${id}`}
            </span>
            <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold flex-shrink-0 ${
              room.status === 'active'
                ? 'bg-success/10 text-success'
                : 'bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-400'
            }`}>
              <svg className={`w-3 h-3 ${room.status === 'active' ? 'animate-pulse' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
              <span className="hidden sm:inline">{statusLabel}</span>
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
            <div className={`flex items-center gap-1.5 min-w-0 p-1 sm:p-1.5 rounded-full transition-colors ${currentTurn === 'pro' ? 'bg-primary/10 pr-2.5 sm:pr-4' : ''}`}>
              <SpectateAvatar
                stance="pro"
                username={room?.pro_username}
                avatarUrl={room?.pro_avatar_url}
                avatarType={room?.pro_avatar_type}
                avatarValue={room?.pro_avatar_value}
              />
              <span className={`font-bold text-gray-900 dark:text-white text-xs sm:text-sm md:text-base truncate max-w-[72px] sm:max-w-[140px] md:max-w-none ${currentTurn === 'pro' ? 'text-primary' : ''}`}>{room?.pro_username || '正方'}</span>
              {currentTurn === 'pro' && (
                <svg className="w-4 h-4 text-primary animate-pulse hidden sm:block shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
              )}
            </div>
            <span className="text-gray-300 dark:text-zinc-700 text-xs font-black uppercase tracking-widest hidden sm:inline px-1 shrink-0">VS</span>
            <span className="text-gray-300 dark:text-zinc-700 text-xs font-black uppercase sm:hidden px-0.5 shrink-0">vs</span>
            <div className={`flex items-center gap-1.5 min-w-0 p-1 sm:p-1.5 rounded-full transition-colors ${currentTurn === 'con' ? 'bg-gray-100 dark:bg-zinc-800 pr-2.5 sm:pr-4' : ''}`}>
              <SpectateAvatar
                stance="con"
                username={room?.con_username}
                avatarUrl={room?.con_avatar_url}
                avatarType={room?.con_avatar_type}
                avatarValue={room?.con_avatar_value}
              />
              <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm md:text-base truncate max-w-[72px] sm:max-w-[140px] md:max-w-none">{room?.con_username || '反方'}</span>
              {currentTurn === 'con' && (
                <svg className="w-4 h-4 text-gray-600 dark:text-gray-400 animate-pulse hidden sm:block shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
              )}
            </div>
          </div>
        </div>

        {/* Phase Indicator & Read-only Turn Countdown */}
        <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-3 overflow-x-auto">
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'opening' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-gray-400 dark:text-gray-500 border-transparent'}`}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
              申論
            </div>
            <svg className="w-3.5 h-3.5 text-gray-300 dark:text-zinc-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'cross_exam' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-gray-400 dark:text-gray-500 border-transparent'}`}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
              質詢
            </div>
            <svg className="w-3.5 h-3.5 text-gray-300 dark:text-zinc-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'closing' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-gray-400 dark:text-gray-500 border-transparent'}`}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              結論
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap">
              {room.status === 'active'
                ? currentTurn === 'pro'
                  ? '正方回合'
                  : currentTurn === 'con'
                  ? '反方回合'
                  : '進行中'
                : statusLabel}
            </span>
            <span className="text-xs sm:text-sm font-mono font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20">
              {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
            </span>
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
                      ? 'bg-primary/10 text-gray-900 dark:text-white rounded-2xl rounded-tl-sm border border-primary/20' 
                      : 'bg-gray-50 dark:bg-zinc-800 text-gray-900 dark:text-white rounded-2xl rounded-tr-sm border border-gray-200 dark:border-zinc-700'
                  }`}>
                    {msg.content}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        {(room.status === 'completed' || room.status === 'finished' || room.status === 'judging') && !room.judge_result && (
          <div className="mx-3.5 md:mx-6 mb-3 px-4 py-2.5 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center gap-2 text-xs md:text-sm font-bold text-primary">
            <span className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
            等待 AI 裁判評分中...
          </div>
        )}
      </div>

      {/* Floating Reactions Overlay */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map(r => (
          <div 
            key={r.id} 
            className="absolute bottom-24 text-base md:text-lg font-bold px-3 py-1 rounded-full bg-white/90 dark:bg-zinc-800/90 text-gray-900 dark:text-white shadow-md border border-gray-200 dark:border-zinc-700 animate-float-up"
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
            <span className="text-xs md:text-sm font-bold text-primary">正方 {proVotes}票</span>
            <span className="text-xs md:text-sm text-gray-500 font-bold flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              旁觀投票總數 {totalVotes} 票
            </span>
            <span className="text-xs md:text-sm font-bold text-gray-600 dark:text-gray-400">反方 {conVotes}票</span>
          </div>
          
          <div className="w-full h-2.5 md:h-4 bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden flex mb-2.5">
            <div className="h-full bg-primary transition-all duration-500" style={{ width: `${proPercent}%` }}></div>
            <div className="h-full bg-gray-500 transition-all duration-500" style={{ width: `${conPercent}%` }}></div>
          </div>
          
          {isParticipant ? (
            <p className="text-center text-xs font-bold text-gray-500 dark:text-gray-400 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700">
              你是本場辯論的{myRole === 'pro' ? '正方' : '反方'}參與者，無法進行觀眾投票
            </p>
          ) : (
            <div className="flex flex-row gap-2">
              <button 
                onClick={() => handleVote('pro')}
                disabled={isVoted || isVoting || isParticipant}
                className={`flex-1 text-xs md:text-sm min-h-[44px] py-2 px-3 flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all duration-300 border disabled:opacity-50 ${
                  userVote === 'pro'
                    ? 'bg-primary text-white dark:text-slate-950 border-primary'
                    : 'border-primary text-primary hover:bg-primary hover:text-white dark:hover:text-slate-950 disabled:hover:bg-transparent disabled:hover:text-primary'
                }`}
              >
                <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
                <span className="hidden sm:inline">{userVote === 'pro' ? '已投正方' : '支持正方'}</span>
                <span className="sm:hidden">{userVote === 'pro' ? '已投正方' : '正方'}</span>
              </button>
              <button 
                onClick={() => handleVote('con')}
                disabled={isVoted || isVoting || isParticipant}
                className={`flex-1 text-xs md:text-sm min-h-[44px] py-2 px-3 flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all duration-300 border disabled:opacity-50 ${
                  userVote === 'con'
                    ? 'bg-gray-600 text-white border-gray-600'
                    : 'border-gray-600 text-gray-600 hover:bg-gray-600 hover:text-white dark:border-gray-400 dark:text-gray-400 dark:hover:bg-gray-600 dark:hover:text-white disabled:hover:bg-transparent disabled:hover:text-gray-600 dark:disabled:hover:text-gray-400'
                }`}
              >
                <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
                <span className="hidden sm:inline">{userVote === 'con' ? '已投反方' : '支持反方'}</span>
                <span className="sm:hidden">{userVote === 'con' ? '已投反方' : '反方'}</span>
              </button>
            </div>
          )}
          
          {(showVoteFeedback || (userVote && !isParticipant)) && (
            <div className="text-center text-xs text-primary mt-2 font-bold animate-in fade-in flex items-center justify-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              已投票（支持{userVote === 'pro' ? '正方' : '反方'}）
            </div>
          )}

          {/* Live Reactions */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 mt-2.5 pt-2.5 border-t border-gray-100 dark:border-zinc-800 flex-wrap">
            <span className="text-xs text-gray-500 font-bold hidden sm:inline">即時反應：</span>
            <button onClick={() => sendReaction('認同')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-primary/10 dark:bg-zinc-800 dark:hover:bg-primary/20 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">認同</button>
            <button onClick={() => sendReaction('精彩')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-primary/10 dark:bg-zinc-800 dark:hover:bg-primary/20 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">精彩</button>
            <button onClick={() => sendReaction('命中')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-primary/10 dark:bg-zinc-800 dark:hover:bg-primary/20 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">命中</button>
            <button onClick={() => sendReaction('火力')} className="px-2.5 sm:px-4 min-h-[40px] sm:min-h-[44px] py-1.5 text-xs sm:text-sm rounded-full bg-gray-50 hover:bg-primary/10 dark:bg-zinc-800 dark:hover:bg-primary/20 text-gray-900 dark:text-white font-bold transition-all active:scale-95 shadow-sm border border-gray-200 dark:border-zinc-700 whitespace-nowrap">火力</button>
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
              <svg className="w-8 h-8 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>
            
            <div className="text-center mb-8">
              <div className="inline-block px-6 py-2 bg-primary/10 text-primary rounded-full text-lg font-black mb-2 shadow-sm border border-primary/25">
                  {room.judge_result.winner === 'pro' ? '正方 獲勝' : room.judge_result.winner === 'con' ? '反方 獲勝' : '平手'}
              </div>
              <div className="text-sm font-bold text-gray-500">
                {room.judge_result?.model ? `${formatModelName(room.judge_result.model)} 裁判判定` : 'AI 裁判一致判定'}
              </div>
            </div>
            
            <div className="mb-6">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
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


    </div>
  );
}
