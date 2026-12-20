'use client';

import { useState, useEffect, useRef, use, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
  getRoom,
  getMessages,
  sendMessage,
  endTurn,
  castSpectatorVote,
  judgeDebate,
  joinRoom,
  cancelDebateRoom,
  claimTurnTimeout,
  extendTurnTime,
  getPrivateRoomJoinInfo,
  type DebateRoomData,
  type DebateMessageData,
} from '@/app/actions/debate';
import ScoreRadarChart from '@/components/ScoreRadarChart';
import PostingTermsNotice from '@/components/PostingTermsNotice';

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

function getAudioContextConstructor(): typeof AudioContext | undefined {
  return window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
}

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

function formatInviteCodeValue(raw: string): string {
  let val = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (val.length > 9) val = val.slice(0, 9);
  if (val.length > 6) {
    return `${val.slice(0, 3)}-${val.slice(3, 6)}-${val.slice(6)}`;
  }
  if (val.length > 3) {
    return `${val.slice(0, 3)}-${val.slice(3)}`;
  }
  return val;
}

const INVITE_CODE_PATTERN = /^[A-Z0-9]{3}-[A-Z0-9]{3}-[A-Z0-9]{3}$/;

type ExtendedRoomData = DebateRoomData & {
  user_vote?: 'pro' | 'con' | null;
  server_now?: string;
};

function DebaterAvatar({
  stance,
  size,
  username,
  avatarUrl,
  avatarType,
  avatarValue,
}: {
  stance: 'pro' | 'con';
  size: 'sm' | 'md';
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
  const sizeClass = size === 'md' ? 'w-14 h-14 text-xl' : 'w-11 h-11 text-lg';

  if (showImage) {
    return (
      <img
        src={avatarUrl}
        alt={stance === 'pro' ? 'Pro Avatar' : 'Con Avatar'}
        referrerPolicy="no-referrer"
        loading="eager"
        onError={() => setFailedUrl(avatarUrl || null)}
        className={`${sizeClass} rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0`}
      />
    );
  }

  if (showGlyph) {
    const glyphStyle =
      stance === 'pro'
        ? 'bg-primary/10 border-2 border-primary/20 text-primary'
        : 'bg-gray-100 dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300';
    return (
      <div className={`${sizeClass} rounded-full ${glyphStyle} flex items-center justify-center font-display font-bold shrink-0`}>
        {trimmedValue}
      </div>
    );
  }

  const initialBg = stance === 'pro' ? 'bg-primary' : 'bg-gray-600 dark:bg-gray-700';
  return (
    <div className={`${sizeClass} rounded-full ${initialBg} flex items-center justify-center text-white font-display font-bold shrink-0`}>
      {initial}
    </div>
  );
}

export default function DebateRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [room, setRoom] = useState<ExtendedRoomData | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DebateMessageData[]>([]);
  const [rawTimeLeft, setRawTimeLeft] = useState(0); // seconds
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [messageInput, setMessageInput] = useState('');
  const myRoleRef = useRef<'pro' | 'con' | 'spectator'>('spectator');
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);

  const [userVote, setUserVote] = useState<'pro' | 'con' | null>(null);
  const [isVoting, setIsVoting] = useState(false);
  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const [isJudging, setIsJudging] = useState(false);
  const isJudgingRef = useRef(false);
  const [judgeProgress, setJudgeProgress] = useState(0);
  const [judgeError, setJudgeError] = useState<string | null>(null);
  const judgeProgressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const judgeDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasTriggeredJudgeRef = useRef(false);
  const hasAutoOpenedJudgeRef = useRef(false);
  const isMountedRef = useRef(true);
  const activeRoomIdRef = useRef(id);

  useEffect(() => {
    activeRoomIdRef.current = id;
  }, [id]);

  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [hasQueryCode, setHasQueryCode] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [privateJoinInfo, setPrivateJoinInfo] = useState<{
    roomId: string;
    code: string;
    openStance: 'pro' | 'con' | null;
    status?: string;
    error?: string;
  } | null>(null);
  const [checkingPrivateCodeKey, setCheckingPrivateCodeKey] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isEndingTurn, setIsEndingTurn] = useState(false);
  const [isExtendingTurn, setIsExtendingTurn] = useState(false);
  const [isSoundEnabled, setIsSoundEnabled] = useState(false);
  const [isTopicExpanded, setIsTopicExpanded] = useState(false);
  const isSoundEnabledRef = useRef(false);

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);

  // Derive myRole directly from room + currentUserId so joining in another tab updates role
  const myRole: 'pro' | 'con' | 'spectator' = useMemo(() => {
    if (!currentUserId || !room) return 'spectator';
    if (room.pro_user_id === currentUserId) return 'pro';
    if (room.con_user_id === currentUserId) return 'con';
    return 'spectator';
  }, [currentUserId, room]);

  useEffect(() => {
    myRoleRef.current = myRole;
  }, [myRole]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (judgeProgressIntervalRef.current) {
        clearInterval(judgeProgressIntervalRef.current);
        judgeProgressIntervalRef.current = null;
      }
      if (judgeDoneTimeoutRef.current) {
        clearTimeout(judgeDoneTimeoutRef.current);
        judgeDoneTimeoutRef.current = null;
      }
    };
  }, []);

  // Read ?code= from window.location.search (avoid un-Suspensed useSearchParams in Next.js 16)
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const searchParams = new URLSearchParams(window.location.search);
      const code = searchParams.get('code')?.trim().toUpperCase() || '';
      if (code) {
        setInviteCodeInput(formatInviteCodeValue(code));
        setHasQueryCode(true);
      } else {
        setHasQueryCode(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const saved = localStorage.getItem('debate_sound_enabled');
      if (saved !== null) {
        const val = saved === 'true';
        setIsSoundEnabled(val);
        isSoundEnabledRef.current = val;
      }
    });
    return () => {
      cancelled = true;
    };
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
    if (nextRoom.judge_result) {
      setJudgeError(null);
    }
  }, []);

  const playNotificationSound = useCallback(() => {
    try {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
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

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 700);
    } catch {}
  }, []);

  useEffect(() => {
    let cancelled = false;
    let hasSubscribedOnce = false;
    let needsResync = false;

    hasTriggeredJudgeRef.current = false;
    hasAutoOpenedJudgeRef.current = false;
    isJudgingRef.current = false;
    if (judgeProgressIntervalRef.current) {
      clearInterval(judgeProgressIntervalRef.current);
      judgeProgressIntervalRef.current = null;
    }
    if (judgeDoneTimeoutRef.current) {
      clearTimeout(judgeDoneTimeoutRef.current);
      judgeDoneTimeoutRef.current = null;
    }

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
        console.error('resyncRoomAndMessages error:', err);
      }
    };

    async function init() {
      await Promise.resolve();
      if (cancelled) return;
      setRoomError(null);
      setIsLoadingRoom(true);
      setUserVote(null);
      setJudgeError(null);
      setIsJudging(false);
      setJudgeProgress(0);
      setIsJudgeModalOpen(false);
      setLoadedDraftKey(null);
      setMessageInput('');
      setMessages([]);
      setPrivateJoinInfo(null);
      setCheckingPrivateCodeKey(null);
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
          setRoomError('載入資料失敗，請稍後再試');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingRoom(false);
        }
      }
    }
    init();

    const roomChannel = supabase
      .channel(`debate_room_${id}`)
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
            console.error('debate_rooms update sync error:', err);
            if (cancelled) return;
          }
          if (payload.new) {
            // Merge only safe core scalar columns; never clobber enriched usernames/avatars/votes/judge_result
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
        { event: 'INSERT', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${id}` },
        (payload) => {
          if (cancelled) return;
          const newMsg = payload.new as DebateMessageData;
          if (!newMsg || typeof newMsg.id !== 'number') return;

          setMessages((prev) => {
            const roomMsgs = prev.filter((m) => m.room_id === id);
            if (roomMsgs.some((m) => m.id === newMsg.id)) return roomMsgs;
            if (newMsg.role !== myRoleRef.current && isSoundEnabledRef.current) {
              playNotificationSound();
            }
            return mergeMessages(roomMsgs, [newMsg]);
          });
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
            console.error('debate_judgments sync error:', err);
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

    return () => {
      cancelled = true;
      supabase.removeChannel(roomChannel);
    };
  }, [id, supabase, applyRoomData, playNotificationSound]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const activeDraftKey = id && myRole !== 'spectator' ? `debate_draft_${id}_${myRole}` : null;
  const draftLoaded = activeDraftKey !== null && loadedDraftKey === activeDraftKey;

  // Load draft from localStorage
  useEffect(() => {
    if (!activeDraftKey) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const draft = localStorage.getItem(activeDraftKey);
      if (draft) {
        setMessageInput((prev) => (prev === '' ? draft : prev));
      }
      setLoadedDraftKey(activeDraftKey);
    });
    return () => {
      cancelled = true;
    };
  }, [activeDraftKey]);

  // Save draft to localStorage
  useEffect(() => {
    if (!draftLoaded || !activeDraftKey) return;
    if (messageInput.trim() === '') {
      localStorage.removeItem(activeDraftKey);
    } else {
      localStorage.setItem(activeDraftKey, messageInput);
    }
  }, [messageInput, draftLoaded, activeDraftKey]);

  // Countdown using server clock offset + claimTurnTimeout at 0:00
  useEffect(() => {
    if (!room?.turn_end_at || room.status !== 'active') return;
    const turnEndAt = room.turn_end_at;
    const endMs = Date.parse(turnEndAt);
    if (!Number.isFinite(endMs)) return;

    let cancelled = false;
    let timeoutTriggered = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;

    const tick = () => {
      if (cancelled) return;
      const adjustedNow = Date.now() + clockOffsetMs;
      const remaining = Math.max(0, Math.ceil((endMs - adjustedNow) / 1000));
      setRawTimeLeft(remaining);

      if (remaining === 0 && (myRole === 'pro' || myRole === 'con') && !timeoutTriggered) {
        timeoutTriggered = true;
        claimTurnTimeout(id)
          .then(async () => {
            if (cancelled) return;
            const [roomRes, msgRes] = await Promise.all([getRoom(id), getMessages(id)]);
            if (cancelled) return;
            if (roomRes.room) {
              applyRoomData(roomRes.room as ExtendedRoomData);
            }
            if (msgRes.messages) {
              setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
            }
            const stillSameExpiredTurn =
              !roomRes.room || (roomRes.room.status === 'active' && roomRes.room.turn_end_at === turnEndAt);
            if (stillSameExpiredTurn && retryCount < 5) {
              retryCount += 1;
              retryTimer = setTimeout(() => {
                if (!cancelled) {
                  timeoutTriggered = false;
                }
              }, 3000);
            }
          })
          .catch(() => {
            if (!cancelled && retryCount < 5) {
              retryCount += 1;
              retryTimer = setTimeout(() => {
                if (!cancelled) {
                  timeoutTriggered = false;
                }
              }, 3000);
            }
          });
      }
    };

    const initTimer = setTimeout(tick, 0);
    const interval = setInterval(tick, 250);
    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      clearInterval(interval);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [room?.turn_end_at, room?.status, clockOffsetMs, id, myRole, applyRoomData]);

  const timeLeft = room?.turn_end_at && room.status === 'active' ? rawTimeLeft : 0;

  const minMessageLength = room?.phase === 'cross_exam' ? 5 : 10;

  const handleSendMessage = async () => {
    if (messageInput.trim().length < minMessageLength) {
      alert(`發言字數不足 (最少 ${minMessageLength} 字)`);
      return;
    }

    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert('現在不是你的回合');
      return;
    }
    if (isSending) return;

    setIsSending(true);
    try {
      const res = await sendMessage(id, messageInput, myRole);
      if (res.error) {
        alert(res.error);
      } else {
        setMessageInput('');
        localStorage.removeItem(`debate_draft_${id}_${myRole}`);
        const [roomRes, msgRes] = await Promise.all([getRoom(id), getMessages(id)]);
        if (!isMountedRef.current || activeRoomIdRef.current !== id) return;
        if (roomRes.room) applyRoomData(roomRes.room as ExtendedRoomData);
        if (msgRes.messages) setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
      }
    } catch {
      alert('發送失敗，請稍後再試');
    } finally {
      setIsSending(false);
    }
  };

  const handleEndTurn = async () => {
    if (myRole === 'spectator' || room?.current_turn !== myRole) {
      alert('現在不是你的回合');
      return;
    }
    if (isEndingTurn) return;

    setIsEndingTurn(true);
    try {
      const phaseArg: 'opening' | 'cross_exam' | 'closing' =
        room.phase === 'cross_exam' || room.phase === 'closing' ? room.phase : 'opening';
      const res = await endTurn(id, myRole, phaseArg);
      if (res.error) {
        alert(res.error);
      } else {
        const [roomRes, msgRes] = await Promise.all([getRoom(id), getMessages(id)]);
        if (!isMountedRef.current || activeRoomIdRef.current !== id) return;
        if (roomRes.room) applyRoomData(roomRes.room as ExtendedRoomData);
        if (msgRes.messages) setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
      }
    } catch {
      alert('結束回合失敗，請稍後再試');
    } finally {
      setIsEndingTurn(false);
    }
  };

  const handleExtendTurn = async () => {
    if (myRole === 'spectator' || room?.current_turn !== myRole) return;
    if (isExtendingTurn) return;
    const used = myRole === 'pro' ? (room?.pro_overtime_used ?? 0) : (room?.con_overtime_used ?? 0);
    if (used >= 2) return;

    setIsExtendingTurn(true);
    try {
      const res = await extendTurnTime(id);
      const [roomRes, msgRes] = await Promise.all([getRoom(id), getMessages(id)]);
      if (!isMountedRef.current || activeRoomIdRef.current !== id) return;
      if (roomRes.room) applyRoomData(roomRes.room as ExtendedRoomData);
      if (msgRes.messages) setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
      if ('error' in res && res.error && !('conflict' in res && res.conflict)) {
        alert(res.error);
      }
    } catch {
      alert('加時失敗，請稍後再試');
    } finally {
      setIsExtendingTurn(false);
    }
  };

  const isVoted = userVote !== null;
  const isParticipant =
    myRole === 'pro' ||
    myRole === 'con' ||
    Boolean(currentUserId && room && (room.pro_user_id === currentUserId || room.con_user_id === currentUserId));

  const canCancelRoom =
    Boolean(room) &&
    room!.status === 'waiting' &&
    isParticipant &&
    !(room!.pro_user_id && room!.con_user_id);

  const handleCancelRoom = async () => {
    if (!canCancelRoom || isCancelling) return;
    if (!window.confirm('確定要取消此辯論嗎？取消後對手將無法加入。')) return;

    setIsCancelling(true);
    try {
      const res = await cancelDebateRoom(id);
      if (res.error) {
        alert(res.error);
        const roomRes = await getRoom(id);
        if (roomRes.room) {
          applyRoomData(roomRes.room as ExtendedRoomData);
        }
      } else {
        router.push('/debate');
      }
    } catch {
      alert('取消失敗，請稍後再試');
    } finally {
      setIsCancelling(false);
    }
  };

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
      }
    } catch {
      alert('投票失敗，請稍後再試');
    } finally {
      setIsVoting(false);
    }
  };

  const handleJudge = useCallback(async () => {
    const targetRoomId = id;
    if (isJudgingRef.current) return;
    isJudgingRef.current = true;
    setIsJudging(true);
    setJudgeError(null);
    setJudgeProgress(8);

    if (judgeProgressIntervalRef.current) {
      clearInterval(judgeProgressIntervalRef.current);
      judgeProgressIntervalRef.current = null;
    }
    if (judgeDoneTimeoutRef.current) {
      clearTimeout(judgeDoneTimeoutRef.current);
      judgeDoneTimeoutRef.current = null;
    }

    judgeProgressIntervalRef.current = setInterval(() => {
      if (!isMountedRef.current || activeRoomIdRef.current !== targetRoomId) return;
      setJudgeProgress((prev) => {
        if (prev >= 95) return prev;
        const step = Math.random() * 2 + 1;
        return Math.min(95, prev + step);
      });
    }, 100);

    try {
      const res = await judgeDebate(targetRoomId);
      if (!isMountedRef.current || activeRoomIdRef.current !== targetRoomId) return;

      if (judgeProgressIntervalRef.current) {
        clearInterval(judgeProgressIntervalRef.current);
        judgeProgressIntervalRef.current = null;
      }

      if ('error' in res && res.error) {
        isJudgingRef.current = false;
        setIsJudging(false);
        setJudgeProgress(0);
        setJudgeError(res.error);
      } else if ('result' in res && res.result) {
        setJudgeProgress(100);
        judgeDoneTimeoutRef.current = setTimeout(() => {
          if (!isMountedRef.current || activeRoomIdRef.current !== targetRoomId) return;
          isJudgingRef.current = false;
          setIsJudging(false);
          setJudgeError(null);
          setRoom((prev) => (prev ? { ...prev, judge_result: res.result, winner: res.winner, status: 'judged' } : prev));
          hasAutoOpenedJudgeRef.current = true;
          setIsJudgeModalOpen(true);
        }, 600);
      } else {
        // E.g. another process already claimed 'judging'; refresh room state cleanly
        isJudgingRef.current = false;
        setIsJudging(false);
        const roomRes = await getRoom(targetRoomId);
        if (!isMountedRef.current || activeRoomIdRef.current !== targetRoomId) return;
        if (roomRes.room) {
          applyRoomData(roomRes.room as ExtendedRoomData);
        }
      }
    } catch {
      if (!isMountedRef.current || activeRoomIdRef.current !== targetRoomId) return;
      if (judgeProgressIntervalRef.current) {
        clearInterval(judgeProgressIntervalRef.current);
        judgeProgressIntervalRef.current = null;
      }
      isJudgingRef.current = false;
      setIsJudging(false);
      setJudgeProgress(0);
      setJudgeError('呼叫 AI 裁判時發生錯誤，請點擊重試');
    }
  }, [id, applyRoomData]);

  // Only participants (pro/con) auto-trigger judgeDebate; never spectators
  useEffect(() => {
    const canTriggerJudge = myRole === 'pro' || myRole === 'con';
    const isCompletedStatus = room?.status === 'completed' || room?.status === 'finished';

    if (
      canTriggerJudge &&
      isCompletedStatus &&
      !isJudgingRef.current &&
      !hasTriggeredJudgeRef.current &&
      !judgeError
    ) {
      hasTriggeredJudgeRef.current = true;
      const timer = setTimeout(() => {
        handleJudge();
      }, 0);
      return () => clearTimeout(timer);
    } else if (
      (room?.status === 'judged' || (!canTriggerJudge && Boolean(room?.judge_result))) &&
      room?.judge_result &&
      !hasAutoOpenedJudgeRef.current
    ) {
      hasAutoOpenedJudgeRef.current = true;
      const timer = setTimeout(() => {
        setIsJudgeModalOpen(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [room?.status, room?.judge_result, myRole, judgeError, handleJudge]);

  const handleJoin = async (stance: 'pro' | 'con') => {
    if (isJoining) return;
    const codeFromInput = inviteCodeInput.trim().toUpperCase();
    const codeFromQuery = new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() || '';
    const effectiveCode = codeFromInput || codeFromQuery || undefined;

    if (room?.visibility === 'private' && !effectiveCode) {
      setJoinError('請先輸入私人邀請碼');
      return;
    }

    setIsJoining(true);
    setJoinError(null);
    try {
      const res = await joinRoom(id, stance, effectiveCode);
      if (res.error) {
        setJoinError(res.error);
      } else {
        const [{ data: { user } }, roomRes, msgRes] = await Promise.all([
          supabase.auth.getUser(),
          getRoom(id),
          getMessages(id),
        ]);
        if (!isMountedRef.current || activeRoomIdRef.current !== id) return;
        setCurrentUserId(user?.id ?? null);
        if (roomRes.room) {
          applyRoomData(roomRes.room as ExtendedRoomData);
        } else if (roomRes.error) {
          setRoomError(roomRes.error);
        }
        if (msgRes.messages) {
          setMessages((prev) => mergeMessages(prev.filter((m) => m.room_id === id), msgRes.messages));
        }
      }
    } catch {
      setJoinError('加入失敗，請稍後再試');
    } finally {
      setIsJoining(false);
    }
  };

  const handleCopyCode = () => {
    if (room?.invite_code && (myRole === 'pro' || myRole === 'con')) {
      navigator.clipboard?.writeText(room.invite_code).catch(() => {});
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleShareLink = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: '辯論', url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).catch(() => {});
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
        const AudioCtx = getAudioContextConstructor();
        if (AudioCtx) {
          const ctx = new AudioCtx();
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
          setTimeout(() => {
            ctx.close().catch(() => {});
          }, 500);
        }
      } catch {}
    }
  };

  const normalizedInviteCode = inviteCodeInput.trim().toUpperCase();
  const isCompleteInviteCode = INVITE_CODE_PATTERN.test(normalizedInviteCode);
  const isPrivateAccessError = Boolean(roomError?.includes('私人') || hasQueryCode);
  const shouldLookupPrivateJoinInfo = !isLoadingRoom && !room && isPrivateAccessError && isCompleteInviteCode;
  const currentPrivateCodeKey = `${id}:${normalizedInviteCode}`;
  const activePrivateJoinInfo =
    shouldLookupPrivateJoinInfo &&
    privateJoinInfo?.roomId === id &&
    privateJoinInfo?.code === normalizedInviteCode
      ? privateJoinInfo
      : null;
  const isCheckingPrivateCode =
    shouldLookupPrivateJoinInfo && checkingPrivateCodeKey === currentPrivateCodeKey;

  useEffect(() => {
    if (!shouldLookupPrivateJoinInfo) return;

    let cancelled = false;
    Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setCheckingPrivateCodeKey(currentPrivateCodeKey);
        const res = await getPrivateRoomJoinInfo(id, normalizedInviteCode);
        if (cancelled) return;
        setPrivateJoinInfo({
          roomId: id,
          code: normalizedInviteCode,
          openStance: res.openStance ?? null,
          status: res.status,
          error: res.error,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setPrivateJoinInfo({
          roomId: id,
          code: normalizedInviteCode,
          openStance: null,
          error: '查詢房間席位失敗，請稍後再試',
        });
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingPrivateCodeKey((prev) => (prev === currentPrivateCodeKey ? null : prev));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, shouldLookupPrivateJoinInfo, normalizedInviteCode, currentPrivateCodeKey]);

  if (isLoadingRoom && !room && !roomError) {
    return <div className="p-20 text-center text-muted-foreground">載入中...</div>;
  }

  if (!room) {
    const vacantStance =
      !isCheckingPrivateCode && activePrivateJoinInfo && !activePrivateJoinInfo.error
        ? activePrivateJoinInfo.openStance
        : null;
    const hasValidatedSeat = vacantStance === 'pro' || vacantStance === 'con';
    return (
      <div className="max-w-lg mx-auto my-12 md:my-20 px-4">
        <div className="bg-background dark:bg-[#111111] rounded-[2rem] border border-gray-200 dark:border-gray-800 p-6 sm:p-8 shadow-sm text-center space-y-5">
          <h2 className="text-2xl font-bold text-foreground font-display">
            {isPrivateAccessError ? '私人辯論' : '無法載入'}
          </h2>
          <p className="text-sm text-muted-foreground">{roomError || '找不到該房間'}</p>

          {isPrivateAccessError && (
            <div className="space-y-4 pt-2 text-left">
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
                  邀請碼
                </label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(formatInviteCodeValue(e.target.value));
                    setPrivateJoinInfo(null);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="例如：ABC-DEF-GHI"
                  maxLength={11}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-muted text-foreground font-mono text-center tracking-widest text-base focus:outline-none focus:border-primary"
                />
              </div>

              {isCheckingPrivateCode && (
                <p className="text-xs font-bold text-muted-foreground text-center flex items-center justify-center gap-1.5">
                  <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  正在查詢空缺席位...
                </p>
              )}

              {!isCheckingPrivateCode && hasValidatedSeat && (
                <div className="rounded-xl bg-primary/10 border border-primary/20 px-3.5 py-2.5 text-center">
                  <span className="text-xs font-bold text-primary">
                    目前空缺席位：{vacantStance === 'pro' ? '正方（贊成）' : '反方（反對）'}
                  </span>
                </div>
              )}

              {!isCheckingPrivateCode && activePrivateJoinInfo?.error && !joinError && (
                <p className="text-xs font-bold text-error text-center">
                  {activePrivateJoinInfo.error}
                </p>
              )}

              {joinError && (
                <p className="text-xs font-bold text-error text-center">{joinError}</p>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => handleJoin('pro')}
                  disabled={isJoining || (hasValidatedSeat && vacantStance !== 'pro')}
                  className={`flex-1 min-h-[44px] py-3 text-sm font-bold rounded-full transition-all ${
                    hasValidatedSeat && vacantStance !== 'pro'
                      ? 'bg-muted text-muted-foreground border border-gray-200 dark:border-gray-700 opacity-50 cursor-not-allowed'
                      : hasValidatedSeat && vacantStance === 'pro'
                      ? 'bg-primary hover:bg-primary/90 text-white ring-2 ring-primary ring-offset-2 ring-offset-background dark:ring-offset-[#111111] shadow-lg shadow-primary/25 disabled:opacity-50'
                      : 'bg-primary hover:bg-primary/90 text-white disabled:opacity-50'
                  }`}
                >
                  {isJoining ? '加入中...' : hasValidatedSeat && vacantStance !== 'pro' ? '正方已有對手' : '加入正方'}
                </button>
                <button
                  onClick={() => handleJoin('con')}
                  disabled={isJoining || (hasValidatedSeat && vacantStance !== 'con')}
                  className={`flex-1 min-h-[44px] py-3 text-sm font-bold rounded-full transition-all ${
                    hasValidatedSeat && vacantStance !== 'con'
                      ? 'bg-muted text-muted-foreground border border-gray-200 dark:border-gray-700 opacity-50 cursor-not-allowed'
                      : hasValidatedSeat && vacantStance === 'con'
                      ? 'bg-gray-700 hover:bg-gray-800 text-white ring-2 ring-gray-500 ring-offset-2 ring-offset-background dark:ring-offset-[#111111] shadow-lg disabled:opacity-50'
                      : 'bg-gray-600 hover:bg-gray-700 text-white disabled:opacity-50'
                  }`}
                >
                  {isJoining ? '加入中...' : hasValidatedSeat && vacantStance !== 'con' ? '反方已有對手' : '加入反方'}
                </button>
              </div>
            </div>
          )}

          <div className="pt-2">
            <Link
              href="/debate"
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-full bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-foreground text-sm font-bold transition-colors"
            >
              返回辯論大廳
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentTurn = room.current_turn;
  const phase = room.phase;
  const proVotes = room.spectator_pro_votes || 0;
  const conVotes = room.spectator_con_votes || 0;
  const totalVotes = proVotes + conVotes;
  const MAX_OVERTIME_CHANCES = 2;
  const proOvertimeLeft = Math.max(0, MAX_OVERTIME_CHANCES - (room.pro_overtime_used ?? 0));
  const conOvertimeLeft = Math.max(0, MAX_OVERTIME_CHANCES - (room.con_overtime_used ?? 0));
  const myOvertimeLeft = myRole === 'pro' ? proOvertimeLeft : myRole === 'con' ? conOvertimeLeft : 0;
  const timerPercent = Math.min(100, Math.max(0, (timeLeft / 210) * 100));
  const formattedTimeLeft = `${Math.floor(timeLeft / 60)}:${(timeLeft % 60).toString().padStart(2, '0')}`;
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
  const phaseOrder = ['opening', 'cross_exam', 'closing'] as const;
  const currentPhaseIdx = phase ? phaseOrder.indexOf(phase as (typeof phaseOrder)[number]) : -1;
  const isDebateEnded =
    room.status === 'completed' ||
    room.status === 'finished' ||
    room.status === 'judging' ||
    room.status === 'judged';
  const phaseHint =
    room.status === 'waiting'
      ? '雙方就定位後將自動開始申論'
      : room.status === 'cancelled'
      ? '此辯論房間已取消'
      : isDebateEnded
      ? room.judge_result
        ? '辯論已結束，可查看 AI 裁判講評'
        : '辯論已結束，等待 AI 裁判結果'
      : phase === 'opening'
      ? '雙方各自立論 · 最少 10 字'
      : phase === 'cross_exam'
      ? '交叉質詢攻防 · 可按結束回合交棒 · 最少 5 字'
      : phase === 'closing'
      ? '總結立場與核心證據 · 最少 10 字'
      : '依階段輪流發言';
  const resolvedWinner = room.judge_result?.winner ?? room.winner;
  const isWaitingPrivateSpectator =
    room.status === 'waiting' && room.visibility === 'private' && myRole === 'spectator';
  const showInlineInviteInput = isWaitingPrivateSpectator && (!hasQueryCode || Boolean(joinError));
  const isPendingJudge =
    (room.status === 'completed' || room.status === 'finished' || room.status === 'judging') &&
    (!room.judge_result || Boolean(judgeError));
  const phaseLabel =
    phase === 'opening' ? '申論' : phase === 'cross_exam' ? '質詢' : phase === 'closing' ? '結論' : '';
  const isMyTurn = room.status === 'active' && myRole !== 'spectator' && currentTurn === myRole;
  const sideOf = (role: 'pro' | 'con'): 'left' | 'right' =>
    myRole === 'pro' || myRole === 'con' ? (role === myRole ? 'right' : 'left') : role === 'pro' ? 'left' : 'right';
  const proPercent = totalVotes === 0 ? 50 : (proVotes / totalVotes) * 100;
  const topicDescription = room.custom_topic_description || room.description;

  const votePanel = (
    <div className="space-y-2.5">
      <p className="text-xs font-bold text-muted-foreground text-center">你支持哪一方？</p>
      <div className="flex gap-3">
        <button
          onClick={() => handleVote('pro')}
          disabled={isVoted || isVoting || isParticipant}
          className={`flex-1 font-bold min-h-[44px] py-3 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 ${
            userVote === 'pro'
              ? 'bg-primary text-white border-primary'
              : 'bg-primary/10 hover:bg-primary/20 text-primary border-primary/20'
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
          {userVote === 'pro' ? '已投正方' : '支持正方'}
        </button>
        <button
          onClick={() => handleVote('con')}
          disabled={isVoted || isVoting || isParticipant}
          className={`flex-1 font-bold min-h-[44px] py-3 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 ${
            userVote === 'con'
              ? 'bg-gray-700 text-white border-gray-700'
              : 'bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-muted-foreground border-gray-200 dark:border-gray-700'
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
          {userVote === 'con' ? '已投反方' : '支持反方'}
        </button>
      </div>
      {userVote && (
        <p className="text-xs font-bold text-center text-primary">
          你已投票支持{userVote === 'pro' ? '正方' : '反方'}
        </p>
      )}
    </div>
  );

  const showRightActionBarOnDesktop =
    room.status === 'cancelled' ||
    room.status === 'waiting' ||
    (room.status === 'active' && myRole !== 'spectator');

  const judgeActionBlock =
    isJudging || isPendingJudge ? (
      judgeError && !isJudging ? (
        <div className="bg-error/10 border border-error/25 rounded-2xl p-4 shadow-sm space-y-3">
          <p className="text-sm font-bold text-error">{judgeError}</p>
          {isParticipant && (
            <button
              onClick={() => handleJudge()}
              className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-3 rounded-full text-sm transition-all shadow-sm"
            >
              重新評分
            </button>
          )}
        </div>
      ) : (
        <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm font-bold text-foreground">
                {isJudging ? 'AI 裁判評分中...' : '等待 AI 裁判評分結果...'}
              </span>
            </div>
            {isJudging && (
              <span className="text-sm font-mono font-bold text-primary">{Math.round(judgeProgress)}%</span>
            )}
          </div>
          {isJudging && (
            <>
              <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden mb-2">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-150 ease-linear"
                  style={{ width: `${judgeProgress}%` }}
                ></div>
              </div>
              <div className="text-xs font-medium text-muted-foreground">
                {judgeProgress < 30 && "正在整理雙方申論、質詢與結論紀錄..."}
                {judgeProgress >= 30 && judgeProgress < 70 && "AI 裁判正進行多面向嚴謹評比..."}
                {judgeProgress >= 70 && judgeProgress < 95 && "計算最終得分與撰寫評審講評中..."}
                {judgeProgress >= 95 && "評分完成！即將顯示結果..."}
              </div>
            </>
          )}
          {!isJudging && isParticipant && (room.status === 'completed' || room.status === 'finished') && (
            <button
              onClick={() => handleJudge()}
              className="mt-3 w-full bg-primary hover:bg-primary/90 text-white font-bold py-2.5 rounded-full text-xs transition-all"
            >
              重新評分
            </button>
          )}
        </div>
      )
    ) : room.status === 'judged' || Boolean(room.judge_result) ? (
      <button
        onClick={() => setIsJudgeModalOpen(true)}
        className="w-full bg-primary hover:bg-primary/90 text-white font-bold min-h-[44px] py-3 rounded-full text-sm transition-all shadow-md flex items-center justify-center gap-2"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
        查看 AI 裁判結果
      </button>
    ) : null;

  return (
    <div className="flex flex-col w-full max-w-[96rem] mx-auto px-3 sm:px-6 xl:px-10 py-2.5 lg:py-4 gap-2.5 lg:gap-3 h-[calc(100dvh-73px)] min-h-[640px] lg:min-h-[560px] font-sans">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <Link href="/debate" className="text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-2 text-sm font-bold tracking-widest uppercase min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-[38px] px-2 -ml-2">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          <span className="hidden sm:inline">返回大廳</span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end">
          <button onClick={toggleSound} aria-label={isSoundEnabled ? '關閉音效' : '開啟音效'} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
            {isSoundEnabled ? (
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
            ) : (
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" /></svg>
            )}
            <span className="hidden sm:inline">音效: {isSoundEnabled ? '開' : '關'}</span>
          </button>
          <button onClick={handleShareLink} aria-label="分享連結" className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
            {copiedLink ? (
              <svg className="w-4 h-4 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            ) : (
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
            )}
            <span className="hidden sm:inline">{copiedLink ? '已複製' : '分享'}</span>
          </button>
          {room?.invite_code && (myRole === 'pro' || myRole === 'con') && (
            <button onClick={handleCopyCode} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 min-h-[44px] md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
              {copiedCode ? (
                <svg className="w-4 h-4 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
              )}
              <span className="font-mono whitespace-nowrap">{copiedCode ? '已複製' : room.invite_code}</span>
            </button>
          )}
          {canCancelRoom && (
            <button
              onClick={handleCancelRoom}
              disabled={isCancelling}
              className="bg-error/10 hover:bg-error/20 border border-error/30 text-error font-bold flex items-center justify-center gap-1.5 px-3 sm:px-3.5 min-h-[44px] md:min-h-[38px] text-xs sm:text-sm rounded-full transition-colors shadow-sm disabled:opacity-50"
            >
              {isCancelling ? (
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0"></span>
              ) : (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              )}
              <span className="whitespace-nowrap">{isCancelling ? '取消中...' : '取消'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 lg:gap-5 xl:gap-6">
        {/* Stage & Scoreboard (Top on < lg, Left on lg+) */}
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
                  {room.visibility === 'private' ? '私人房間' : '公開房間'}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl lg:text-2xl font-bold font-display text-center lg:text-left text-foreground leading-snug break-words">
                {room.custom_topic_title || room.title}
              </h1>
              {topicDescription && (
                <div className="space-y-1">
                  <p className={`text-xs lg:text-sm text-muted-foreground leading-relaxed text-center lg:text-left ${isTopicExpanded ? 'max-h-28 overflow-y-auto lg:max-h-none' : 'line-clamp-1 lg:line-clamp-3'}`}>
                    {topicDescription}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsTopicExpanded((prev) => !prev)}
                    className="text-xs font-bold text-primary hover:underline block mx-auto lg:mx-0"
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
                <DebaterAvatar
                  stance="pro"
                  size="sm"
                  username={room.pro_username}
                  avatarUrl={room.pro_avatar_url}
                  avatarType={room.pro_avatar_type}
                  avatarValue={room.pro_avatar_value}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="font-bold text-sm md:text-base text-foreground truncate">
                      {room.pro_username || '等待加入'}
                    </p>
                    {myRole === 'pro' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold shrink-0">
                        你
                      </span>
                    )}
                  </div>
                  {room.status === 'waiting' && !room.pro_user_id && myRole === 'spectator' ? (
                    <button
                      onClick={() => handleJoin('pro')}
                      disabled={isJoining}
                      className="mt-1 px-3 py-1 bg-primary text-white text-xs font-bold rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      {isJoining ? '加入中...' : '加入正方'}
                    </button>
                  ) : (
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
                  )}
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
                ) : isJudging || isPendingJudge ? (
                  <div className="flex flex-col items-center gap-1">
                    <span className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold text-primary whitespace-nowrap">
                      {isJudging ? `AI 評分中 ${Math.round(judgeProgress)}%` : 'AI 評分中'}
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
                <DebaterAvatar
                  stance="con"
                  size="sm"
                  username={room.con_username}
                  avatarUrl={room.con_avatar_url}
                  avatarType={room.con_avatar_type}
                  avatarValue={room.con_avatar_value}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-row-reverse items-center gap-1.5 min-w-0">
                    <p className="font-bold text-sm md:text-base text-foreground truncate">
                      {room.con_username || '等待加入'}
                    </p>
                    {myRole === 'con' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold shrink-0">
                        你
                      </span>
                    )}
                  </div>
                  {room.status === 'waiting' && !room.con_user_id && myRole === 'spectator' ? (
                    <button
                      onClick={() => handleJoin('con')}
                      disabled={isJoining}
                      className="mt-1 px-3 py-1 bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold rounded-full transition-colors disabled:opacity-50"
                    >
                      {isJoining ? '加入中...' : '加入反方'}
                    </button>
                  ) : (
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
                  )}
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

            {/* Phase Stepper + Rule Hint */}
            <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-stretch sm:justify-between gap-1.5 lg:gap-2 pt-2.5 lg:pt-3 border-t border-gray-200 dark:border-gray-800">
              <div className="flex items-center gap-1.5 md:gap-2.5 overflow-x-auto">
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
              <p className="text-[11px] sm:text-xs font-medium text-muted-foreground shrink-0">
                {phaseHint}
              </p>
            </div>

            {/* Audience Tug Bar */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest shrink-0">觀眾風向</span>
              <span className="text-[10px] font-bold text-primary whitespace-nowrap shrink-0">正方 {proVotes}</span>
              <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden flex">
                <div className="h-full bg-primary transition-all duration-500" style={{ width: `${proPercent}%` }} />
                <div className="h-full bg-gray-400 transition-all duration-500" style={{ width: `${100 - proPercent}%` }} />
              </div>
              <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap shrink-0">{conVotes} 反方</span>
            </div>

            {/* Desktop/iPad-Landscape Context Actions */}
            {room.status === 'active' && !isParticipant && (
              <div className="hidden lg:block pt-3 border-t border-gray-200 dark:border-gray-800">
                {votePanel}
              </div>
            )}
            {isDebateEnded && (
              <div className="hidden lg:block pt-3 border-t border-gray-200 dark:border-gray-800 space-y-3">
                {judgeActionBlock}
                {!isParticipant && votePanel}
              </div>
            )}
          </div>
        </aside>

        {/* Chat Arena + Action Bar (Bottom on < lg, Right on lg+) */}
        <section className="flex-1 min-h-0 flex flex-col gap-2.5 lg:gap-3 lg:col-span-7 xl:col-span-8">
          {/* Chat Card */}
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
                    : '輪到發言的一方可於下方輸入論點並送出。'}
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
                const side = sideOf(role);
                const username = role === 'pro' ? room.pro_username : room.con_username;
                const label = `${role === 'pro' ? '正方' : '反方'}${username ? ` · ${username}` : ''}${role === myRole ? ' (你)' : ''}`;
                return (
                  <div key={msg.id} className={`flex flex-col ${side === 'right' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] md:max-w-[78%] xl:max-w-[70%] flex flex-col ${side === 'right' ? 'items-end' : 'items-start'}`}>
                      <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-1.5 px-2">
                        {label}
                      </span>
                      <div
                        className={`px-4 py-3 md:px-6 md:py-4 text-sm md:text-base leading-relaxed shadow-sm break-words ${
                          role === 'pro'
                            ? 'bg-primary text-white'
                            : 'bg-muted text-foreground border border-gray-200 dark:border-gray-800'
                        } ${side === 'right' ? 'rounded-3xl rounded-tr-sm' : 'rounded-3xl rounded-tl-sm'}`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Action Bar */}
          <div className={`shrink-0 bg-background dark:bg-[#111111] rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${showRightActionBarOnDesktop ? '' : 'lg:hidden'}`}>
            {room.status === 'cancelled' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                <span className="text-sm font-bold text-muted-foreground">此辯論已取消</span>
                <Link
                  href="/debate"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-full bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-foreground text-sm font-bold transition-colors"
                >
                  返回辯論大廳
                </Link>
              </div>
            ) : room.status === 'waiting' && myRole === 'spectator' ? (
              <div className="space-y-3">
                <p className="text-sm font-bold text-foreground text-center">選擇空缺席位加入辯論</p>
                {showInlineInviteInput && (
                  <div className="max-w-xs mx-auto">
                    <input
                      type="text"
                      value={inviteCodeInput}
                      onChange={(e) => {
                        setInviteCodeInput(formatInviteCodeValue(e.target.value));
                        if (joinError) setJoinError(null);
                      }}
                      placeholder="輸入邀請碼（ABC-DEF-GHI）"
                      maxLength={11}
                      aria-label="私人邀請碼"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-gray-200 dark:border-gray-700 bg-muted text-foreground font-mono text-sm tracking-widest text-center focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
                <div className="flex gap-3">
                  {!room.pro_user_id && (
                    <button
                      onClick={() => handleJoin('pro')}
                      disabled={isJoining}
                      className="flex-1 min-h-[44px] py-2.5 bg-primary text-white text-sm font-bold rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      {isJoining ? '加入中...' : '加入正方'}
                    </button>
                  )}
                  {!room.con_user_id && (
                    <button
                      onClick={() => handleJoin('con')}
                      disabled={isJoining}
                      className="flex-1 min-h-[44px] py-2.5 bg-gray-600 hover:bg-gray-700 text-white text-sm font-bold rounded-full transition-colors disabled:opacity-50"
                    >
                      {isJoining ? '加入中...' : '加入反方'}
                    </button>
                  )}
                </div>
                {joinError && <p className="text-xs font-bold text-error text-center">{joinError}</p>}
              </div>
            ) : room.status === 'waiting' ? (
              <p className="text-sm font-bold text-muted-foreground text-center py-2">
                你已就位，等待對手加入… 可分享連結或邀請碼給對手。
              </p>
            ) : room.status === 'active' && myRole !== 'spectator' ? (
              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 px-1 mb-2 text-xs font-bold text-muted-foreground">
                  <span className={isMyTurn ? 'text-primary' : ''}>
                    {isMyTurn
                      ? `輪到你發言 · ${phaseLabel} · 最少 ${minMessageLength} 字`
                      : `對手發言中，請稍候（${formattedTimeLeft}）`}
                  </span>
                  <div className="flex items-center gap-2.5 ml-auto">
                    {isMyTurn && (
                      <button
                        type="button"
                        onClick={handleExtendTurn}
                        disabled={isExtendingTurn || myOvertimeLeft <= 0}
                        title="手動延長 30 秒；若倒數歸零仍有次數也會自動加時"
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                          myOvertimeLeft <= 0
                            ? 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700'
                            : timeLeft <= 30
                            ? 'bg-error/10 hover:bg-error/20 text-error border-error/30'
                            : 'bg-primary/10 hover:bg-primary/20 text-primary border-primary/25'
                        }`}
                      >
                        {isExtendingTurn
                          ? '加時中...'
                          : myOvertimeLeft > 0
                          ? `+30秒 (剩 ${myOvertimeLeft} 次)`
                          : '加時已用完'}
                      </button>
                    )}
                    <span className={messageInput.trim().length >= minMessageLength ? 'text-primary' : ''}>
                      {messageInput.trim().length} 字
                    </span>
                  </div>
                </div>
                <div className="flex gap-2 md:gap-4 items-end">
                  <textarea
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder={isMyTurn ? '輸入你的辯論發言...' : '等待對手發言...'}
                    className="flex-1 min-w-0 bg-muted border border-gray-200 dark:border-gray-700 rounded-2xl outline-none resize-none px-3.5 py-2.5 xl:px-5 xl:py-3.5 text-base sm:text-sm md:text-base font-medium text-foreground placeholder:text-muted-foreground min-h-[44px] xl:min-h-[52px] max-h-[100px] xl:max-h-[140px] focus:border-primary focus:ring-1 focus:ring-primary transition-all disabled:opacity-50"
                    rows={1}
                    disabled={currentTurn !== myRole || isSending}
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={currentTurn !== myRole || isSending}
                    aria-label="送出發言"
                    className="bg-primary hover:bg-primary/90 text-white w-11 h-11 xl:w-14 xl:h-14 rounded-full flex items-center justify-center flex-shrink-0 transition-transform shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:bg-muted disabled:text-muted-foreground"
                  >
                    {isSending ? (
                      <div className="w-5 h-5 xl:w-6 xl:h-6 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <svg className="w-5 h-5 xl:w-6 xl:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                    )}
                  </button>
                  {isMyTurn && room.phase === 'cross_exam' && (
                    <button
                      onClick={handleEndTurn}
                      disabled={currentTurn !== myRole || room?.phase !== 'cross_exam' || isEndingTurn}
                      aria-label="結束回合"
                      className="bg-background hover:bg-muted text-foreground font-bold px-3 lg:px-5 min-w-[44px] h-11 xl:h-14 rounded-full flex items-center justify-center gap-1 md:gap-2 flex-shrink-0 text-sm transition-colors border border-gray-200 dark:border-gray-700 disabled:opacity-50"
                    >
                      {isEndingTurn ? (
                        <><div className="w-4 h-4 md:w-5 md:h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> <span className="hidden sm:inline">處理中...</span></>
                      ) : (
                        <><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg> <span className="hidden sm:inline">結束回合</span></>
                      )}
                    </button>
                  )}
                </div>
                <div className="px-1 mt-1.5 pt-1.5 md:mt-2 md:pt-2 border-t border-gray-100 dark:border-gray-800">
                  <PostingTermsNotice variant="minimal" />
                </div>
              </div>
            ) : room.status === 'active' ? (
              votePanel
            ) : (
              <div className="space-y-3">
                {judgeActionBlock}
                {!isParticipant && votePanel}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Judge Modal */}
      {isJudgeModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background dark:bg-[#111111] rounded-[2rem] md:rounded-[2.5rem] shadow-2xl max-w-5xl w-full p-5 sm:p-8 md:p-10 border border-gray-200 dark:border-gray-800 relative animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto custom-scrollbar">
            <button 
              onClick={() => setIsJudgeModalOpen(false)} 
              aria-label="關閉裁判結果"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            
            <h3 className="text-3xl font-bold tracking-tighter text-foreground font-display mb-6 md:mb-8 flex items-center gap-3">
              <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
              裁判結果
            </h3>
            
            {room?.judge_result ? (
                <>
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
                      <div className="bg-muted rounded-3xl p-6 text-sm md:text-base leading-relaxed text-foreground border border-gray-200 dark:border-gray-800 whitespace-pre-wrap">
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
                </>
            ) : (
                <div className="text-center py-12 text-muted-foreground">載入評分結果中...</div>
            )}
            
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
