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

  if (showImage) {
    return (
      <img
        src={avatarUrl}
        alt={stance === 'pro' ? 'Pro Avatar' : 'Con Avatar'}
        referrerPolicy="no-referrer"
        loading="eager"
        onError={() => setFailedUrl(avatarUrl || null)}
        className="w-11 h-11 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0"
      />
    );
  }

  if (showGlyph) {
    const glyphStyle =
      stance === 'pro'
        ? 'bg-primary/10 border-2 border-primary/20 text-primary'
        : 'bg-gray-100 dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300';
    return (
      <div className={`w-11 h-11 rounded-full ${glyphStyle} flex items-center justify-center font-display font-bold text-lg shrink-0`}>
        {trimmedValue}
      </div>
    );
  }

  const initialBg = stance === 'pro' ? 'bg-primary' : 'bg-gray-600 dark:bg-gray-700';
  return (
    <div className={`w-11 h-11 rounded-full ${initialBg} flex items-center justify-center text-white font-display font-bold text-lg shrink-0`}>
      {initial}
    </div>
  );
}

const REACTION_OPTIONS = ['認同', '精彩', '命中', '火力'] as const;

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
  const [isTopicExpanded, setIsTopicExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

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

    const ALLOWED_REACTIONS = new Set<string>(REACTION_OPTIONS);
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
                    pro_overtime_used: raw.pro_overtime_used !== undefined ? raw.pro_overtime_used : prev.pro_overtime_used,
                    con_overtime_used: raw.con_overtime_used !== undefined ? raw.con_overtime_used : prev.con_overtime_used,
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

  const handleShareLink = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: '辯論旁觀席', url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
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
    return <div className="p-20 text-center text-muted-foreground">載入旁觀房間中...</div>;
  }

  if (!room) {
    return (
      <div className="max-w-lg mx-auto my-12 md:my-20 px-4">
        <div className="bg-background dark:bg-[#111111] rounded-[2rem] border border-gray-200 dark:border-gray-800 p-6 sm:p-8 shadow-sm text-center space-y-5">
          <h2 className="text-2xl font-bold text-foreground font-display">無法進入旁觀房間</h2>
          <p className="text-sm text-muted-foreground">{roomError || '找不到該房間'}</p>
          <div className="pt-2">
            <Link
              href="/debate/spectate"
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-full bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-foreground text-sm font-bold transition-colors"
            >
              返回旁觀列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentTurn = room.current_turn;
  const phase = room.phase;
  const timeLeft = room.turn_end_at && room.status === 'active' ? rawTimeLeft : 0;
  const MAX_OVERTIME_CHANCES = 2;
  const proOvertimeLeft = Math.max(0, MAX_OVERTIME_CHANCES - (room.pro_overtime_used ?? 0));
  const conOvertimeLeft = Math.max(0, MAX_OVERTIME_CHANCES - (room.con_overtime_used ?? 0));
  const timerPercent = Math.min(100, Math.max(0, (timeLeft / 210) * 100));
  const formattedTimeLeft = `${Math.floor(timeLeft / 60)}:${(timeLeft % 60).toString().padStart(2, '0')}`;
  const proVotes = room.spectator_pro_votes || 0;
  const conVotes = room.spectator_con_votes || 0;
  const totalVotes = proVotes + conVotes;
  const proPercent = totalVotes === 0 ? 50 : (proVotes / totalVotes) * 100;
  const topicDescription = room.custom_topic_description || room.description;
  const phaseOrder = ['opening', 'cross_exam', 'closing'] as const;
  const currentPhaseIdx = phase ? phaseOrder.indexOf(phase as (typeof phaseOrder)[number]) : -1;
  const phaseLabel =
    phase === 'opening' ? '申論' : phase === 'cross_exam' ? '質詢' : phase === 'closing' ? '結論' : '';
  const isDebateEnded =
    room.status === 'completed' ||
    room.status === 'finished' ||
    room.status === 'judging' ||
    room.status === 'judged';
  const isPendingJudge =
    (room.status === 'completed' || room.status === 'finished' || room.status === 'judging') &&
    !room.judge_result;
  const resolvedWinner = room.judge_result?.winner ?? room.winner;
  const statusLabel =
    room.status === 'active'
      ? '進行中'
      : room.status === 'waiting'
      ? '等待中'
      : room.status === 'judging'
      ? '評分中'
      : room.status === 'cancelled'
      ? '已取消'
      : room.status === 'judged'
      ? '已宣判'
      : '已結束';

  const judgeStatusBlock = room.judge_result ? (
    <button
      onClick={() => setIsJudgeModalOpen(true)}
      className="w-full bg-primary hover:bg-primary/90 text-white font-bold min-h-[44px] py-3 rounded-full text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
    >
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
      查看 AI 裁判結果
    </button>
  ) : isPendingJudge ? (
    <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-primary">
      <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
      等待 AI 裁判評分中...
    </div>
  ) : null;

  const votePanel = isParticipant ? (
    <p className="text-center text-xs font-bold text-muted-foreground py-2.5 px-3 rounded-2xl bg-muted border border-gray-200 dark:border-gray-800">
      你是本場辯論的{myRole === 'pro' ? '正方' : '反方'}參與者，無法進行觀眾投票
    </p>
  ) : (
    <div className="space-y-2.5">
      <p className="text-xs font-bold text-muted-foreground text-center">你支持哪一方？</p>
      <div className="flex gap-2.5">
        <button
          onClick={() => handleVote('pro')}
          disabled={isVoted || isVoting || isParticipant}
          className={`flex-1 font-bold min-h-[44px] py-2.5 px-3 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
            userVote === 'pro'
              ? 'bg-primary text-white border-primary'
              : 'bg-primary/10 hover:bg-primary/20 text-primary border-primary/20'
          }`}
        >
          <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
          <span>{userVote === 'pro' ? '已投正方' : '支持正方'}</span>
        </button>
        <button
          onClick={() => handleVote('con')}
          disabled={isVoted || isVoting || isParticipant}
          className={`flex-1 font-bold min-h-[44px] py-2.5 px-3 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
            userVote === 'con'
              ? 'bg-gray-700 text-white border-gray-700'
              : 'bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-muted-foreground border-gray-200 dark:border-gray-700'
          }`}
        >
          <svg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
          <span>{userVote === 'con' ? '已投反方' : '支持反方'}</span>
        </button>
      </div>
      {(showVoteFeedback || userVote) && (
        <p className="text-xs font-bold text-center text-primary animate-in fade-in">
          你已投票支持{userVote === 'pro' ? '正方' : '反方'}
        </p>
      )}
    </div>
  );

  const reactionsPanel = (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2 pt-2.5 border-t border-gray-200 dark:border-gray-800 flex-wrap">
      <span className="text-[11px] font-bold text-muted-foreground hidden sm:inline">即時反應：</span>
      {REACTION_OPTIONS.map((label) => (
        <button
          key={label}
          type="button"
          onClick={() => sendReaction(label)}
          className="px-3 sm:px-3.5 min-h-[38px] sm:min-h-[40px] py-1.5 text-xs sm:text-sm rounded-full bg-muted hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-foreground font-bold transition-all active:scale-95 border border-gray-200 dark:border-gray-700 whitespace-nowrap cursor-pointer"
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col w-full max-w-[96rem] mx-auto px-3 sm:px-6 xl:px-10 py-2.5 lg:py-4 gap-2.5 lg:gap-3 h-[calc(100dvh-73px)] min-h-[640px] lg:min-h-[560px] font-sans relative">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <Link
          href="/debate/spectate"
          className="text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-2 text-sm font-bold tracking-widest uppercase min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-[38px] px-2 -ml-2"
        >
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          <span className="hidden sm:inline">返回旁觀列表</span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold shrink-0">
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
            旁觀模式
          </span>
          {isParticipant && (
            <Link
              href={`/debate/${id}`}
              className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 min-h-[44px] md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm"
            >
              回到辯論房
            </Link>
          )}
          <button
            type="button"
            onClick={handleShareLink}
            aria-label="分享連結"
            className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm cursor-pointer"
          >
            {copiedLink ? (
              <svg className="w-4 h-4 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            ) : (
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
            )}
            <span className="hidden sm:inline">{copiedLink ? '已複製' : '分享'}</span>
          </button>
          {room.judge_result && (
            <button
              type="button"
              onClick={() => setIsJudgeModalOpen(true)}
              className="bg-primary hover:bg-primary/90 text-white font-bold flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[44px] md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm cursor-pointer"
            >
              裁判結果
            </button>
          )}
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 lg:gap-5 xl:gap-6">
        {/* Stage & Spectate Controls (Top on < lg, Left on lg+) */}
        <aside className="shrink-0 lg:col-span-5 xl:col-span-4 lg:min-h-0 lg:overflow-y-auto custom-scrollbar">
          <div className="bg-background dark:bg-[#111111] rounded-2xl lg:rounded-[2rem] border border-gray-200 dark:border-gray-800 shadow-sm p-3 sm:p-4 lg:p-5 xl:p-6 space-y-2.5 sm:space-y-3 lg:space-y-4">
            {/* Topic */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 sm:gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border shrink-0 ${
                    room.status === 'active'
                      ? 'bg-primary/10 text-primary border-primary/20'
                      : room.status === 'cancelled'
                      ? 'bg-error/10 text-error border-error/25'
                      : 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700'
                  }`}
                >
                  {room.status === 'active' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  )}
                  {statusLabel}
                </span>
                <span className="bg-muted text-muted-foreground border border-gray-200 dark:border-gray-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase shrink-0">
                  公開旁觀
                </span>
              </div>
              <h1 className="text-lg sm:text-xl lg:text-2xl font-bold font-display text-center lg:text-left text-foreground leading-snug break-words">
                {room.custom_topic_title || room.title || `議題 #${id}`}
              </h1>
              {topicDescription && (
                <div className="space-y-1">
                  <p className={`text-xs lg:text-sm text-muted-foreground leading-relaxed text-center lg:text-left ${isTopicExpanded ? 'max-h-28 overflow-y-auto lg:max-h-none' : 'line-clamp-1 lg:line-clamp-3'}`}>
                    {topicDescription}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsTopicExpanded((prev) => !prev)}
                    className="text-xs font-bold text-primary hover:underline block mx-auto lg:mx-0 cursor-pointer"
                  >
                    {isTopicExpanded ? '收合' : '展開說明'}
                  </button>
                </div>
              )}
            </div>

            {/* Matchup & Timer Responsive Grid */}
            <div className="grid grid-cols-[1fr_auto_1fr] lg:grid-cols-2 items-center lg:items-stretch gap-1.5 sm:gap-3 lg:gap-2.5">
              {/* Pro Card */}
              <div
                className={`order-1 lg:order-2 flex items-center gap-2 sm:gap-2.5 min-w-0 p-1.5 sm:p-2 lg:p-3 rounded-2xl transition-all border ${
                  room.status === 'active' && currentTurn === 'pro'
                    ? 'border-primary/40 ring-2 ring-primary bg-primary/5'
                    : 'border-transparent lg:border-gray-200/80 lg:dark:border-gray-800 lg:bg-muted/20 ring-2 ring-transparent'
                }`}
              >
                <SpectateAvatar
                  stance="pro"
                  username={room.pro_username}
                  avatarUrl={room.pro_avatar_url}
                  avatarType={room.pro_avatar_type}
                  avatarValue={room.pro_avatar_value}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm md:text-base text-foreground truncate">
                    {room.pro_username || '等待加入'}
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-medium text-muted-foreground">正方 · 贊成</span>
                    {room.status === 'active' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-bold whitespace-nowrap">
                        加時 {proOvertimeLeft}/{MAX_OVERTIME_CHANCES}
                      </span>
                    )}
                    {room.status === 'active' && currentTurn === 'pro' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-primary animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                        發言中
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Timer / Status Banner */}
              <div className="order-2 lg:order-1 lg:col-span-2 text-center min-w-[84px] lg:min-w-0 shrink-0 lg:bg-muted/40 lg:dark:bg-[#161616] lg:border lg:border-gray-200/80 lg:dark:border-gray-800 lg:rounded-2xl lg:px-4 lg:py-3">
                {room.status === 'active' ? (
                  <>
                    <div className="flex flex-col items-center lg:flex-row lg:items-center lg:justify-between lg:gap-3">
                      <div className="lg:text-left">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                          {phaseLabel}
                        </div>
                        <div className="hidden lg:block text-xs font-bold text-foreground mt-0.5">
                          {currentTurn === 'pro' ? '← 正方發言' : '反方發言 →'}
                        </div>
                      </div>
                      <div
                        className={`text-2xl sm:text-3xl lg:text-4xl font-mono font-bold tabular-nums leading-none ${
                          timeLeft <= 30 ? 'text-error' : 'text-primary'
                        }`}
                      >
                        {formattedTimeLeft}
                      </div>
                      <div className="lg:hidden text-[10px] font-bold text-muted-foreground mt-0.5">
                        {currentTurn === 'pro' ? '← 正方發言' : '反方發言 →'}
                      </div>
                    </div>
                    <div className="hidden lg:block w-full h-1.5 bg-muted rounded-full overflow-hidden mt-2.5">
                      <div
                        className={`h-full rounded-full transition-all duration-1000 linear ${timeLeft <= 30 ? 'bg-error' : 'bg-primary'}`}
                        style={{ width: `${timerPercent}%` }}
                      />
                    </div>
                  </>
                ) : room.status === 'waiting' ? (
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-2.5">
                    <div className="text-2xl md:text-3xl font-display font-bold text-muted-foreground tracking-widest">
                      VS
                    </div>
                    <div className="text-[10px] md:text-xs font-bold text-muted-foreground">
                      等待對手加入
                    </div>
                  </div>
                ) : isPendingJudge ? (
                  <div className="flex flex-col items-center gap-1">
                    <span className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold text-primary whitespace-nowrap">
                      等待 AI 裁判評分中
                    </span>
                  </div>
                ) : room.status === 'judged' || Boolean(room.judge_result) ? (
                  <div className="text-sm md:text-base font-bold text-primary whitespace-nowrap">
                    {resolvedWinner === 'pro' ? '正方獲勝' : resolvedWinner === 'con' ? '反方獲勝' : '平手'}
                  </div>
                ) : room.status === 'cancelled' ? (
                  <div className="text-sm md:text-base font-bold text-error whitespace-nowrap">
                    已取消
                  </div>
                ) : (
                  <div className="text-sm md:text-base font-bold text-muted-foreground whitespace-nowrap">
                    辯論結束
                  </div>
                )}
              </div>

              {/* Con Card */}
              <div
                className={`order-3 flex flex-row-reverse text-right items-center gap-2 sm:gap-2.5 min-w-0 p-1.5 sm:p-2 lg:p-3 rounded-2xl transition-all border ${
                  room.status === 'active' && currentTurn === 'con'
                    ? 'border-primary/40 ring-2 ring-primary bg-primary/5'
                    : 'border-transparent lg:border-gray-200/80 lg:dark:border-gray-800 lg:bg-muted/20 ring-2 ring-transparent'
                }`}
              >
                <SpectateAvatar
                  stance="con"
                  username={room.con_username}
                  avatarUrl={room.con_avatar_url}
                  avatarType={room.con_avatar_type}
                  avatarValue={room.con_avatar_value}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm md:text-base text-foreground truncate">
                    {room.con_username || '等待加入'}
                  </p>
                  <div className="flex flex-row-reverse items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-medium text-muted-foreground">反方 · 反對</span>
                    {room.status === 'active' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-bold whitespace-nowrap">
                        加時 {conOvertimeLeft}/{MAX_OVERTIME_CHANCES}
                      </span>
                    )}
                    {room.status === 'active' && currentTurn === 'con' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-primary animate-pulse">
                        發言中
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile-only Thin Timer Bar */}
            {room.status === 'active' && (
              <div className="lg:hidden w-full h-1 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 linear ${timeLeft <= 30 ? 'bg-error' : 'bg-primary'}`}
                  style={{ width: `${timerPercent}%` }}
                />
              </div>
            )}

            {/* Phase Stepper */}
            <div className="flex items-center gap-1.5 md:gap-2.5 overflow-x-auto pt-2.5 lg:pt-3 border-t border-gray-200 dark:border-gray-800">
              {[
                { key: 'opening', num: '01', label: '申論' },
                { key: 'cross_exam', num: '02', label: '質詢' },
                { key: 'closing', num: '03', label: '結論' },
              ].map((step, idx) => {
                const isCompleted = isDebateEnded || currentPhaseIdx > idx;
                const isActive = !isDebateEnded && room.status === 'active' && currentPhaseIdx === idx;
                return (
                  <div key={step.key} className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
                    {idx > 0 && (
                      <svg className="w-3.5 h-3.5 text-gray-300 dark:text-gray-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    )}
                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1 md:px-3.5 md:py-1 rounded-full text-xs font-bold transition-colors border whitespace-nowrap ${
                        isActive
                          ? 'bg-primary/10 text-primary border-primary/25'
                          : isCompleted
                          ? 'bg-muted/60 text-foreground border-gray-200 dark:border-gray-800'
                          : 'bg-transparent text-muted-foreground border-transparent'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-75">{step.num}</span>
                      <span>{step.label}</span>
                      {isCompleted && (
                        <svg className="w-3.5 h-3.5 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Audience Wind-Direction Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-primary whitespace-nowrap">正方 {proVotes} 票</span>
                <span className="text-muted-foreground uppercase tracking-widest">觀眾風向 · 共 {totalVotes} 票</span>
                <span className="text-muted-foreground whitespace-nowrap">{conVotes} 票 反方</span>
              </div>
              <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden flex">
                <div className="h-full bg-primary transition-all duration-500" style={{ width: `${proPercent}%` }} />
                <div className="h-full bg-gray-400 transition-all duration-500" style={{ width: `${100 - proPercent}%` }} />
              </div>
            </div>

            {/* Desktop Spectate Controls */}
            <div className="hidden lg:block pt-3 border-t border-gray-200 dark:border-gray-800 space-y-3">
              {judgeStatusBlock}
              {votePanel}
              {reactionsPanel}
            </div>
          </div>
        </aside>

        {/* Chat Arena + Mobile/Tablet Controls (Bottom on < lg, Right on lg+) */}
        <section className="flex-1 min-h-0 flex flex-col gap-2.5 lg:gap-3 lg:col-span-7 xl:col-span-8">
          <div
            ref={chatContainerRef}
            className="flex-1 min-h-0 overflow-y-auto bg-background dark:bg-[#111111] rounded-2xl lg:rounded-[2rem] border border-gray-200 dark:border-gray-800 shadow-sm p-3.5 sm:p-5 lg:p-6 space-y-4 custom-scrollbar"
          >
            {messages.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4 py-10">
                <p className="text-sm font-bold text-foreground">尚無辯論發言紀錄</p>
                <p className="text-xs text-muted-foreground mt-1.5 max-w-sm">
                  {room.status === 'waiting'
                    ? '等待正反雙方就定位後，即可開始申論交鋒。'
                    : room.status === 'cancelled'
                    ? '此辯論房間已取消。'
                    : '辯手送出發言後，內容將即時同步顯示於此。'}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'system') {
                  return (
                    <div key={msg.id} className="flex flex-col items-center">
                      <div className="bg-muted border border-gray-200 dark:border-gray-800 text-muted-foreground text-[10px] tracking-widest uppercase font-bold px-4 sm:px-6 py-2 rounded-full text-center break-words max-w-full">
                        {msg.content}
                      </div>
                    </div>
                  );
                }
                const role = msg.role === 'pro' ? 'pro' : 'con';
                const username = role === 'pro' ? room.pro_username : room.con_username;
                const label = `${role === 'pro' ? '正方' : '反方'}${username ? ` · ${username}` : ''}`;
                return (
                  <div key={msg.id} className={`flex flex-col ${role === 'con' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] md:max-w-[78%] xl:max-w-[70%] flex flex-col ${role === 'con' ? 'items-end' : 'items-start'}`}>
                      <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-1.5 px-2">
                        {label}
                      </span>
                      <div
                        className={`px-4 py-3 md:px-6 md:py-4 text-sm md:text-base leading-relaxed shadow-sm break-words ${
                          role === 'pro'
                            ? 'bg-primary text-white rounded-3xl rounded-tl-sm'
                            : 'bg-muted text-foreground border border-gray-200 dark:border-gray-800 rounded-3xl rounded-tr-sm'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Mobile/Tablet Bottom Spectate Bar */}
          <div className="lg:hidden shrink-0 bg-background dark:bg-[#111111] rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2.5">
            {judgeStatusBlock}
            {votePanel}
            {reactionsPanel}
          </div>
        </section>
      </div>

      {/* Floating Reactions Overlay */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            className="absolute bottom-24 text-sm md:text-base font-bold px-3.5 py-1.5 rounded-full bg-background/95 dark:bg-[#161616]/95 text-foreground shadow-lg border border-primary/30 animate-float-up"
            style={{ left: `${r.left}%` }}
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Judge Modal */}
      {room.judge_result && isJudgeModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background dark:bg-[#111111] rounded-[2rem] md:rounded-[2.5rem] shadow-2xl max-w-5xl w-full p-5 sm:p-8 md:p-10 border border-gray-200 dark:border-gray-800 relative animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsJudgeModalOpen(false)}
              aria-label="關閉裁判結果"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>

            <h3 className="text-3xl font-bold tracking-tighter text-foreground font-display mb-6 md:mb-8 flex items-center gap-3">
              <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>

            <div className="text-center mb-6 md:mb-8">
              <div
                className={`inline-block px-8 py-3 rounded-full text-xl font-bold mb-4 shadow-lg border ${
                  room.judge_result.winner === 'pro'
                    ? 'bg-primary text-white border-primary/20'
                    : room.judge_result.winner === 'con'
                    ? 'bg-error text-white border-error/20'
                    : 'bg-secondary/15 text-foreground border-secondary/30'
                }`}
              >
                {room.judge_result.winner === 'pro'
                  ? room.pro_username
                    ? `正方 (${room.pro_username}) 獲勝`
                    : '正方 獲勝'
                  : room.judge_result.winner === 'con'
                  ? room.con_username
                    ? `反方 (${room.con_username}) 獲勝`
                    : '反方 獲勝'
                  : '平手'}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-muted-foreground">
                {room.judge_result?.model ? `${formatModelName(room.judge_result.model)} 裁判判定` : 'AI 裁判一致判定'}
              </div>
            </div>

            <div className={`mb-8 grid grid-cols-1 gap-6 lg:gap-8 items-start ${room.judge_result.scores ? 'lg:grid-cols-12' : ''}`}>
              <div className={`${room.judge_result.scores ? 'lg:col-span-6' : ''} animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150 fill-mode-both`}>
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                  <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  AI 評審講評
                </h4>
                <div className="bg-muted rounded-3xl p-6 text-sm md:text-base leading-relaxed text-foreground border border-gray-200 dark:border-gray-800 whitespace-pre-wrap break-words">
                  {room.judge_result.reasoning}
                </div>
              </div>

              {room.judge_result.scores && (
                <div className="lg:col-span-6 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-300 fill-mode-both">
                  <ScoreRadarChart
                    scores={room.judge_result.scores}
                    proName={room.pro_username ? `正方 (${room.pro_username})` : '正方'}
                    conName={room.con_username ? `反方 (${room.con_username})` : '反方'}
                  />
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-gray-200 dark:border-gray-800 mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em]">觀眾票選獎</h4>
                <span
                  className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border ${
                    proVotes > conVotes
                      ? 'bg-primary/10 text-primary border-primary/20'
                      : conVotes > proVotes
                      ? 'bg-error/10 text-error border-error/20'
                      : 'bg-secondary/15 text-foreground border-secondary/30'
                  }`}
                >
                  {proVotes > conVotes
                    ? room.pro_username
                      ? `正方 (${room.pro_username})`
                      : '正方'
                    : conVotes > proVotes
                    ? room.con_username
                      ? `反方 (${room.con_username})`
                      : '反方'
                    : '平手'}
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
