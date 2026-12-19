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
  const [isSoundEnabled, setIsSoundEnabled] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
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
          .then(async (res) => {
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
              roomRes.room?.status === 'active' && roomRes.room?.turn_end_at === turnEndAt;
            if ((res?.error || stillSameExpiredTurn) && retryCount < 5) {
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
                <p className="text-xs font-bold text-red-500 text-center">
                  {activePrivateJoinInfo.error}
                </p>
              )}

              {joinError && (
                <p className="text-xs font-bold text-red-500 text-center">{joinError}</p>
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
  const isWaitingPrivateSpectator =
    room.status === 'waiting' && room.visibility === 'private' && myRole === 'spectator';
  const showInlineInviteInput = isWaitingPrivateSpectator && (!hasQueryCode || Boolean(joinError));
  const isPendingJudge =
    (room.status === 'completed' || room.status === 'finished' || room.status === 'judging') &&
    (!room.judge_result || Boolean(judgeError));

  return (
    <div className="flex-grow w-full max-w-[100rem] mx-auto px-3 sm:px-6 md:px-12 py-3 md:py-10 h-[calc(100dvh-73px)] md:h-auto md:min-h-[calc(100dvh-73px)] font-sans flex flex-col overflow-hidden md:overflow-visible">
      {/* Header */}
      <div className="mb-3 md:mb-6 flex-shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 md:mb-6">
          <Link href="/debate" className="text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-2 text-sm font-bold tracking-widest uppercase min-w-[44px] min-h-[44px] px-2 -ml-2">
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            <span className="hidden sm:inline">返回大廳</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            <button onClick={toggleSound} aria-label={isSoundEnabled ? '關閉音效' : '開啟音效'} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-w-[44px] min-h-[44px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
              {isSoundEnabled ? (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
              ) : (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" /></svg>
              )}
              <span className="hidden sm:inline">音效: {isSoundEnabled ? '開' : '關'}</span>
            </button>
            <button onClick={handleShareLink} aria-label="分享連結" className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-w-[44px] min-h-[44px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
              {copiedLink ? (
                <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
              )}
              <span className="hidden sm:inline">{copiedLink ? '已複製' : '分享'}</span>
            </button>
            {room?.invite_code && (myRole === 'pro' || myRole === 'con') && (
              <button onClick={handleCopyCode} className="bg-background border border-gray-200 dark:border-gray-800 hover:bg-muted text-foreground font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-h-[44px] text-xs sm:text-sm rounded-full transition-colors shadow-sm">
                {copiedCode ? (
                  <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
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
                className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-600 dark:text-red-400 font-bold flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[44px] text-xs sm:text-sm rounded-full transition-colors shadow-sm disabled:opacity-50"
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

        <div className="bg-background dark:bg-[#111111] p-3.5 sm:p-5 md:p-10 rounded-2xl md:rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm transition-all duration-500 hover:shadow-xl">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2.5 md:gap-6">
            <div className="min-w-0 w-full md:w-auto flex-1">
              <div className="hidden md:flex items-center gap-3 mb-2">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 辯論主題</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:gap-4 mb-1 md:mb-2">
                <h1 className="text-lg sm:text-2xl md:text-5xl font-bold tracking-tighter text-foreground font-display truncate max-w-full min-w-0">
                  {room.custom_topic_title || room.title}
                </h1>
                {myRole !== 'spectator' && (
                  <span className="bg-primary/10 border border-primary/20 text-primary px-3 py-0.5 md:px-4 md:py-1 rounded-full text-[10px] font-bold uppercase tracking-widest whitespace-nowrap shrink-0">你是{myRole === 'pro' ? '正方' : '反方'}</span>
                )}
                <div className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border shrink-0 ${room.status === 'active' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700'}`}>
                  <svg className={`w-3 h-3 ${room.status === 'active' ? 'animate-pulse' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
                  {room.status === 'active' ? '進行中' : room.status === 'waiting' ? '等待中' : room.status === 'cancelled' ? '已取消' : '已結束'}
                </div>
              </div>
              {(room.custom_topic_description || room.description) && (
                <p className="text-xs md:text-base text-muted-foreground mt-1 md:mt-2 font-medium max-w-3xl line-clamp-1 md:line-clamp-none">
                  {room.custom_topic_description || room.description}
                </p>
              )}
            </div>
            <div className={`hidden md:flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase border shrink-0 ${room.status === 'active' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700'}`}>
              <svg className={`w-3 h-3 ${room.status === 'active' ? 'animate-pulse' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
              {room.status === 'active' ? '進行中' : room.status === 'waiting' ? '等待中' : room.status === 'cancelled' ? '已取消' : '已結束'}
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 md:mt-8 md:pt-8 border-t border-gray-200 dark:border-gray-800 flex items-center justify-start sm:justify-center gap-2 md:gap-6 overflow-x-auto">
            <div className={`flex items-center gap-1.5 md:gap-2 px-3 py-1 md:px-6 md:py-2 rounded-full text-xs md:text-sm font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'opening' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
              申論
            </div>
            <svg className="w-4 h-4 md:w-5 md:h-5 text-gray-300 dark:text-gray-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-1.5 md:gap-2 px-3 py-1 md:px-6 md:py-2 rounded-full text-xs md:text-sm font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'cross_exam' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
              質詢
            </div>
            <svg className="w-4 h-4 md:w-5 md:h-5 text-gray-300 dark:text-gray-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            <div className={`flex items-center gap-1.5 md:gap-2 px-3 py-1 md:px-6 md:py-2 rounded-full text-xs md:text-sm font-bold transition-colors border whitespace-nowrap shrink-0 ${phase === 'closing' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-transparent text-muted-foreground border-transparent'}`}>
              <svg className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              結論
            </div>
          </div>

          {/* Mobile Status & Action Strip */}
          <div className="md:hidden mt-2.5 pt-2.5 border-t border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xs font-bold text-foreground whitespace-nowrap">
                {room.status === 'active'
                  ? (currentTurn === 'pro' ? '正方回合' : '反方回合')
                  : room.status === 'waiting'
                  ? '等待對手'
                  : room.status === 'cancelled'
                  ? '已取消'
                  : '辯論結束'}
              </span>
              <span className="text-sm font-mono font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20">
                {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {showInlineInviteInput && (
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(formatInviteCodeValue(e.target.value));
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="輸入邀請碼"
                  maxLength={11}
                  aria-label="私人邀請碼"
                  className="w-32 px-2.5 min-h-[44px] rounded-full border border-gray-200 dark:border-gray-700 bg-muted text-foreground font-mono text-xs text-center tracking-wider focus:outline-none focus:border-primary"
                />
              )}
              {room.status === 'waiting' && !room.pro_user_id && myRole === 'spectator' && (
                <button
                  onClick={() => handleJoin('pro')}
                  disabled={isJoining}
                  className="px-3 min-h-[44px] bg-primary text-white text-xs font-bold rounded-full hover:bg-primary/90 transition-colors whitespace-nowrap"
                >
                  {isJoining ? '加入中...' : '加入正方'}
                </button>
              )}
              {room.status === 'waiting' && !room.con_user_id && myRole === 'spectator' && (
                <button
                  onClick={() => handleJoin('con')}
                  disabled={isJoining}
                  className="px-3 min-h-[44px] bg-gray-600 text-white text-xs font-bold rounded-full hover:bg-gray-700 transition-colors whitespace-nowrap"
                >
                  {isJoining ? '加入中...' : '加入反方'}
                </button>
              )}
              {(isJudging || (isPendingJudge && !judgeError)) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-full text-xs font-bold">
                  <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></span>
                  {isJudging ? `評分 ${Math.round(judgeProgress)}%` : 'AI 評分中'}
                </span>
              )}
              {judgeError && !isJudging && isPendingJudge && isParticipant && (
                <button
                  onClick={() => handleJudge()}
                  className="px-3 min-h-[44px] bg-red-500 text-white text-xs font-bold rounded-full hover:bg-red-600 transition-colors whitespace-nowrap"
                >
                  重新評分
                </button>
              )}
              {room.status === 'judged' && !isJudging && (
                <button
                  onClick={() => setIsJudgeModalOpen(true)}
                  className="px-3 min-h-[44px] bg-primary text-white text-xs font-bold rounded-full hover:bg-primary/90 transition-colors whitespace-nowrap"
                >
                  查看裁判結果
                </button>
              )}
              <button
                onClick={() => setIsMobileSidebarOpen(true)}
                className="px-3 min-h-[44px] bg-muted hover:bg-gray-200 dark:hover:bg-gray-800 text-foreground text-xs font-bold rounded-full border border-gray-200 dark:border-gray-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                <span>詳情與投票</span>
              </button>
            </div>
            {joinError && (
              <p className="w-full text-xs font-bold text-red-500 mt-1">{joinError}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 gap-4 md:gap-10 min-h-0 md:pb-[100px] overflow-hidden md:overflow-visible">
        {/* Chat Area */}
        <div className="lg:col-span-8 flex flex-col flex-1 min-h-0 md:h-[700px] lg:h-[800px] bg-background dark:bg-[#111111] rounded-2xl md:rounded-[2.5rem] border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-all duration-500 hover:shadow-xl relative">
          <div ref={chatContainerRef} className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-6 md:p-8 space-y-4 md:space-y-6 custom-scrollbar md:pb-[210px]">
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'system' ? 'items-center' : msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                {msg.role === 'system' ? (
                  <div className="bg-muted border border-gray-200 dark:border-gray-800 text-muted-foreground text-[10px] tracking-widest uppercase font-bold px-4 sm:px-6 py-2 rounded-full text-center break-words max-w-full">
                    {msg.content}
                  </div>
                ) : (
                  <div className={`max-w-[85%] md:max-w-[75%] flex flex-col ${msg.role === 'pro' ? 'items-end' : 'items-start'}`}>
                    <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-1.5 px-2">{msg.role === 'pro' ? '正方' : '反方'}</span>
                    <div className={`px-4 py-3 md:px-6 md:py-4 text-sm md:text-base leading-relaxed shadow-sm break-words ${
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
          <div className="bg-background dark:bg-[#111111] border-t border-gray-200 dark:border-gray-800 p-3 sm:p-4 md:p-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-8 shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.1)] shrink-0 z-10 relative md:absolute md:bottom-0 md:left-0 md:right-0 w-full">
            <div className="flex gap-2 md:gap-4 items-end max-w-[100rem] mx-auto">
              <textarea 
                value={messageInput}
                onChange={e => setMessageInput(e.target.value)}
                placeholder="輸入你的辯論發言..."
                className="flex-1 min-w-0 bg-muted border border-gray-200 dark:border-gray-700 rounded-2xl outline-none resize-none px-3.5 py-2.5 md:px-6 md:py-4 text-base sm:text-sm md:text-base font-medium text-foreground placeholder:text-muted-foreground min-h-[44px] md:min-h-[60px] max-h-[100px] md:max-h-[140px] focus:border-primary focus:ring-1 focus:ring-primary transition-all disabled:opacity-50"
                rows={1}
                disabled={myRole === 'spectator' || currentTurn !== myRole || isSending}
              />
              <button 
                onClick={handleSendMessage}
                disabled={myRole === 'spectator' || currentTurn !== myRole || isSending}
                aria-label="送出發言"
                className="bg-primary hover:bg-primary/90 text-white w-11 h-11 md:w-16 md:h-16 rounded-full flex items-center justify-center flex-shrink-0 transition-transform shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 disabled:bg-muted disabled:text-muted-foreground"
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
                aria-label="結束回合"
                className="bg-background hover:bg-muted text-foreground font-bold px-3 md:px-6 min-w-[44px] h-11 md:h-16 rounded-full flex items-center justify-center gap-1 md:gap-2 flex-shrink-0 text-sm transition-colors border border-gray-200 dark:border-gray-700 disabled:opacity-50"
              >
                {isEndingTurn ? (
                  <><div className="w-4 h-4 md:w-5 md:h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> <span className="hidden md:inline">處理中...</span></>
                ) : (
                  <><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg> <span className="hidden md:inline">結束回合</span></>
                )}
              </button>
            </div>
            <div className="flex justify-between items-center px-1 mt-2 md:mt-3 text-xs font-bold text-muted-foreground">
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                最少 {minMessageLength} 字
              </span>
              <span className={messageInput.trim().length >= minMessageLength ? 'text-primary' : ''}>{messageInput.trim().length} 字</span>
            </div>
            <div className="px-1 mt-1.5 pt-1.5 md:mt-2 md:pt-2 border-t border-gray-100 dark:border-gray-800">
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

            {showInlineInviteInput && (
              <div className="mb-4 p-4 rounded-2xl bg-muted/50 border border-gray-200 dark:border-gray-800 space-y-2">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  私人邀請碼
                </label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(formatInviteCodeValue(e.target.value));
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="例如：ABC-DEF-GHI"
                  maxLength={11}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-background text-foreground font-mono text-sm tracking-widest text-center focus:outline-none focus:border-primary"
                />
                {joinError && <p className="text-xs font-bold text-red-500">{joinError}</p>}
              </div>
            )}
            {!showInlineInviteInput && joinError && (
              <p className="mb-4 text-xs font-bold text-red-500">{joinError}</p>
            )}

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
            
            {isParticipant ? (
              <p className="text-xs font-bold text-muted-foreground text-center py-3 rounded-2xl bg-muted/40 border border-gray-200 dark:border-gray-800">
                辯論雙方不參與觀眾投票
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-4">
                  <button 
                    onClick={() => handleVote('pro')}
                    disabled={isVoted || isVoting || isParticipant}
                    className={`flex-1 font-bold py-4 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 ${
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
                    className={`flex-1 font-bold py-4 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2 border disabled:opacity-50 ${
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
            )}
            
            {/* AI Judge Scoring Progress Bar / Error Retry */}
            {(isJudging || isPendingJudge) && (
              <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800 animate-in fade-in">
                {judgeError && !isJudging ? (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 rounded-3xl p-6 shadow-sm space-y-4">
                    <p className="text-sm font-bold text-red-600 dark:text-red-400">{judgeError}</p>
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
                  <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-3xl p-6 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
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
                )}
              </div>
            )}

            {/* View Judge Result Button */}
            {(room.status === 'judged' || Boolean(room.judge_result)) && !isJudging && (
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

      {/* Mobile Sidebar Drawer */}
      {isMobileSidebarOpen && (
        <div className="md:hidden fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
          <div className="bg-background dark:bg-[#111111] w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t sm:border border-gray-200 dark:border-gray-800 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight text-foreground font-display">辯論資訊與觀眾席</h3>
              <button
                onClick={() => setIsMobileSidebarOpen(false)}
                aria-label="關閉面板"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {showInlineInviteInput && (
              <div className="p-3.5 rounded-2xl bg-muted/50 border border-gray-200 dark:border-gray-800 space-y-2">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  私人邀請碼
                </label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(formatInviteCodeValue(e.target.value));
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="例如：ABC-DEF-GHI"
                  maxLength={11}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-background text-foreground font-mono text-sm tracking-widest text-center focus:outline-none focus:border-primary"
                />
                {joinError && <p className="text-xs font-bold text-red-500">{joinError}</p>}
              </div>
            )}
            {!showInlineInviteInput && joinError && (
              <p className="text-xs font-bold text-red-500">{joinError}</p>
            )}

            {/* Debaters */}
            <div className="space-y-3">
              <div className={`flex items-center gap-3 p-4 rounded-2xl border ${currentTurn === 'pro' ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/50' : 'bg-muted/30 border-gray-200 dark:border-gray-800'}`}>
                {room.pro_avatar_type === 'google' && room.pro_avatar_url ? (
                  <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-11 h-11 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0" />
                ) : room.pro_avatar_type === 'character' || room.pro_avatar_type === 'emoji' ? (
                  <div className="w-11 h-11 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-display font-bold text-lg shrink-0">{room.pro_avatar_value}</div>
                ) : room.pro_avatar_url && room.pro_avatar_type === 'default' ? (
                  <img src={room.pro_avatar_url} alt="Pro Avatar" className="w-11 h-11 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-primary flex items-center justify-center text-white font-display font-bold text-lg shrink-0">{room.pro_username ? room.pro_username.charAt(0).toUpperCase() : '正'}</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-foreground truncate">{room.pro_username || '等待加入...'}</p>
                  <p className="text-xs font-medium text-muted-foreground">贊成</p>
                </div>
                {room.status === 'waiting' && !room.pro_user_id && myRole === 'spectator' ? (
                  <button
                    onClick={() => handleJoin('pro')}
                    disabled={isJoining}
                    className="px-4 min-h-[44px] bg-primary text-white text-xs font-bold rounded-full hover:bg-primary/90 transition-colors flex-shrink-0"
                  >
                    {isJoining ? '加入中...' : '加入正方'}
                  </button>
                ) : currentTurn === 'pro' ? (
                  <svg className="w-5 h-5 text-primary animate-pulse shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                ) : null}
              </div>

              <div className={`flex items-center gap-3 p-4 rounded-2xl border ${currentTurn === 'con' ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/50' : 'bg-muted/30 border-gray-200 dark:border-gray-800'}`}>
                {room.con_avatar_type === 'google' && room.con_avatar_url ? (
                  <img src={room.con_avatar_url} alt="Con Avatar" className="w-11 h-11 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0" />
                ) : room.con_avatar_type === 'character' || room.con_avatar_type === 'emoji' ? (
                  <div className="w-11 h-11 rounded-full bg-gray-100 dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-300 font-display font-bold text-lg shrink-0">{room.con_avatar_value}</div>
                ) : room.con_avatar_url && room.con_avatar_type === 'default' ? (
                  <img src={room.con_avatar_url} alt="Con Avatar" className="w-11 h-11 rounded-full object-cover shadow-sm border border-gray-200 dark:border-gray-700 shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-gray-600 dark:bg-gray-700 flex items-center justify-center text-white font-display font-bold text-lg shrink-0">{room.con_username ? room.con_username.charAt(0).toUpperCase() : '反'}</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-foreground truncate">{room.con_username || '等待加入...'}</p>
                  <p className="text-xs font-medium text-muted-foreground">反對</p>
                </div>
                {room.status === 'waiting' && !room.con_user_id && myRole === 'spectator' ? (
                  <button
                    onClick={() => handleJoin('con')}
                    disabled={isJoining}
                    className="px-4 min-h-[44px] bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold rounded-full transition-colors flex-shrink-0"
                  >
                    {isJoining ? '加入中...' : '加入反方'}
                  </button>
                ) : currentTurn === 'con' ? (
                  <svg className="w-5 h-5 text-primary animate-pulse shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                ) : null}
              </div>
            </div>

            {/* Timer */}
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">發言剩餘時間</span>
                <span className="text-2xl font-mono font-bold text-primary">{Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}</span>
              </div>
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-1000 linear" style={{ width: `${(timeLeft / 210) * 100}%` }}></div>
              </div>
            </div>

            {/* Spectator Voting */}
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-primary uppercase tracking-widest">正方 {proVotes} 票</span>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">反方 {conVotes} 票</span>
              </div>
              <div className="w-full h-3 bg-muted rounded-full overflow-hidden flex">
                <div className="h-full bg-primary transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (proVotes / (proVotes + conVotes)) * 100}%` }}></div>
                <div className="h-full bg-gray-400 transition-all duration-500" style={{ width: `${proVotes === 0 && conVotes === 0 ? 50 : (conVotes / (proVotes + conVotes)) * 100}%` }}></div>
              </div>
              {isParticipant ? (
                <p className="text-xs font-bold text-muted-foreground text-center py-2.5 rounded-2xl bg-muted/40 border border-gray-200 dark:border-gray-800">
                  辯論雙方不參與觀眾投票
                </p>
              ) : (
                <>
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
                      {userVote === 'con' ? '已投反方' : '支持反方'}
                    </button>
                  </div>
                  {userVote && (
                    <p className="text-xs font-bold text-center text-primary">
                      你已投票支持{userVote === 'pro' ? '正方' : '反方'}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* AI Judge Progress / Error Retry */}
            {(isJudging || isPendingJudge) && (
              judgeError && !isJudging ? (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 rounded-2xl p-4 space-y-3">
                  <p className="text-xs font-bold text-red-600 dark:text-red-400">{judgeError}</p>
                  {isParticipant && (
                    <button
                      onClick={() => handleJudge()}
                      className="w-full bg-primary hover:bg-primary/90 text-white font-bold min-h-[44px] py-2.5 rounded-full text-sm transition-all"
                    >
                      重新評分
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl p-4">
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
                    <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all duration-150 ease-linear" style={{ width: `${judgeProgress}%` }}></div>
                    </div>
                  )}
                  {!isJudging && isParticipant && (room.status === 'completed' || room.status === 'finished') && (
                    <button
                      onClick={() => handleJudge()}
                      className="mt-3 w-full bg-primary hover:bg-primary/90 text-white font-bold min-h-[44px] py-2 rounded-full text-xs transition-all"
                    >
                      重新評分
                    </button>
                  )}
                </div>
              )
            )}

            {/* View Judge Result */}
            {(room.status === 'judged' || Boolean(room.judge_result)) && !isJudging && (
              <button
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsJudgeModalOpen(true);
                }}
                className="w-full bg-primary hover:bg-primary/90 text-white font-bold min-h-[44px] py-3 rounded-full text-sm transition-all shadow-md flex items-center justify-center gap-2"
              >
                查看 AI 裁判結果
              </button>
            )}
          </div>
        </div>
      )}

      {/* Judge Modal */}
      {isJudgeModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background dark:bg-[#111111] rounded-[2rem] md:rounded-[2.5rem] shadow-2xl max-w-xl w-full p-5 sm:p-8 md:p-12 border border-gray-200 dark:border-gray-800 relative animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto custom-scrollbar">
            <button 
              onClick={() => setIsJudgeModalOpen(false)} 
              aria-label="關閉裁判結果"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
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
                        {room.judge_result.winner === 'pro' ? '正方 獲勝' : room.judge_result.winner === 'con' ? '反方 獲勝' : '平手'}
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
                  {proVotes > conVotes ? '正方' : conVotes > proVotes ? '反方' : '平手'}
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
