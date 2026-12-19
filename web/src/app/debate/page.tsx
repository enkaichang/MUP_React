'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Users, Clock, Plus, PlusCircle, Radio, ChevronLeft, ChevronRight, X, AlertCircle, Loader2, Eye, Trophy, Crown, Shuffle, Lock, Globe
} from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { createClient } from '@/utils/supabase/client';
import {
  getWaitingRooms,
  getMyWaitingRooms,
  createDebateRoom,
  joinMatchmakingQueue,
  getRoomByInviteCode,
  getLeaderboard,
  type DebateRoomData,
  type LeaderboardEntry,
} from '@/app/actions/debate';
import { getAsyncDebateStanceCounts } from '@/app/actions/async_debate';
import { getArticles } from '@/app/actions/article';
import { sanitizeUrl } from '@/utils/url';

function PodiumAvatar({
  entry,
  rank,
  compact = false,
}: {
  entry: LeaderboardEntry;
  rank: number;
  compact?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const displayName = entry.display_name || entry.username || 'User';
  const initial = Array.from(displayName.trim())[0]?.toUpperCase() || 'U';
  const showGlyph =
    (entry.avatar_type === 'character' || entry.avatar_type === 'emoji') &&
    Boolean(entry.avatar_value.trim());
  const hasImgFailed = failedUrl === entry.avatar_url;
  const showImage = !showGlyph && Boolean(entry.avatar_url) && !hasImgFailed;

  const sizeClass = compact
    ? 'w-9 h-9 text-sm'
    : rank === 1
      ? 'w-14 h-14 md:w-20 md:h-20 text-lg md:text-2xl'
      : rank <= 3
        ? 'w-12 h-12 md:w-14 md:h-14 text-base md:text-lg'
        : 'w-10 h-10 md:w-12 md:h-12 text-sm md:text-base';

  const ringClass =
    rank === 1
      ? 'border-2 border-primary ring-4 ring-primary/20 bg-primary/15 text-primary'
      : rank === 2
        ? 'border-2 border-secondary/70 bg-secondary/15 text-primary'
        : rank === 3
          ? 'border-2 border-gray-300 dark:border-gray-600 bg-muted text-foreground'
          : 'border border-gray-200 dark:border-gray-700 bg-muted text-muted-foreground';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {!compact && rank === 1 && (
        <span
          aria-hidden="true"
          className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-primary text-white dark:text-slate-950 flex items-center justify-center shadow-md z-10"
        >
          <Crown className="w-3.5 h-3.5" />
        </span>
      )}
      <div
        className={`${sizeClass} ${ringClass} rounded-full overflow-hidden flex items-center justify-center font-black shadow-sm transition-transform duration-300 group-hover:scale-105`}
      >
        {showImage ? (
          <img
            src={entry.avatar_url}
            alt={displayName}
            referrerPolicy="no-referrer"
            loading="eager"
            onError={() => setFailedUrl(entry.avatar_url)}
            className="w-full h-full object-cover"
          />
        ) : showGlyph ? (
          <span>{entry.avatar_value}</span>
        ) : (
          <span>{initial}</span>
        )}
      </div>
    </div>
  );
}

interface AsyncDebateCard {
  id: string;
  title: string;
  proPercent: number;
  conPercent: number;
  participants: number;
  timeLeft: string;
  tag: string;
  image: string;
}

export default function DebatePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const roomsRequestIdRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [asyncDebatesData, setAsyncDebatesData] = useState<AsyncDebateCard[]>([]);
  const [loadingAsync, setLoadingAsync] = useState(true);
  
  // Live rooms state
  const [liveRooms, setLiveRooms] = useState<DebateRoomData[]>([]);
  const [myWaitingRooms, setMyWaitingRooms] = useState<DebateRoomData[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  // Leaderboard state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [stance, setStance] = useState<'pro'|'con'>('pro');
  const [visibility, setVisibility] = useState<'public'|'private'>('public');
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Join modal state
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinErrorMsg, setJoinErrorMsg] = useState('');

  // Matchmaking modal state
  const [isMatchmakingModalOpen, setIsMatchmakingModalOpen] = useState(false);
  const [matchmakingStance, setMatchmakingStance] = useState<'pro' | 'con'>('pro');
  const [isMatchmaking, setIsMatchmaking] = useState(false);
  const [matchmakingError, setMatchmakingError] = useState('');

  const openCreateModal = () => {
    setErrorMsg('');
    setIsModalOpen(true);
  };
  const closeCreateModal = () => {
    setIsModalOpen(false);
    setErrorMsg('');
  };
  const openJoinModal = () => {
    setJoinErrorMsg('');
    setIsJoinModalOpen(true);
  };
  const closeJoinModal = () => {
    setIsJoinModalOpen(false);
    setJoinErrorMsg('');
  };
  const openMatchmakingModal = () => {
    setMatchmakingError('');
    setIsMatchmakingModalOpen(true);
  };
  const closeMatchmakingModal = () => {
    setIsMatchmakingModalOpen(false);
    setMatchmakingError('');
  };

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      const reqId = ++roomsRequestIdRef.current;
      const [roomsSettled, myRoomsSettled, articlesSettled, leaderboardSettled] = await Promise.allSettled([
        getWaitingRooms(),
        getMyWaitingRooms(),
        getArticles(),
        getLeaderboard(),
      ]);

      if (cancelled) return;

      if (reqId === roomsRequestIdRef.current) {
        if (roomsSettled.status === 'fulfilled') {
          const { rooms, error } = roomsSettled.value;
          if (error) {
            setRoomsError(error);
          } else if (rooms) {
            setLiveRooms(rooms);
            setRoomsError(null);
          }
        } else {
          setRoomsError('無法載入等待中的辯論');
        }

        if (myRoomsSettled.status === 'fulfilled' && myRoomsSettled.value.rooms) {
          setMyWaitingRooms(myRoomsSettled.value.rooms);
        }
      }
      setLoadingRooms(false);

      if (leaderboardSettled.status === 'fulfilled') {
        const { leaderboard: lbData, error: lbError } = leaderboardSettled.value;
        if (lbError) {
          setLeaderboardError(lbError);
        } else {
          setLeaderboard((lbData || []) as LeaderboardEntry[]);
          setLeaderboardError(null);
        }
      } else {
        setLeaderboardError('無法載入排行榜資料');
      }
      setLoadingLeaderboard(false);

      if (articlesSettled.status === 'fulfilled') {
        const articles = articlesSettled.value;
        const asyncArticles = articles.filter(a => a.async_debate);
        let stanceCounts: Record<string, { pro: number; con: number; total: number }> = {};
        if (asyncArticles.length > 0) {
          try {
            stanceCounts = await getAsyncDebateStanceCounts(asyncArticles.map(a => a.id));
          } catch (err) {
            console.error('Failed to fetch async debate stance counts:', err);
          }
        }
        if (cancelled) return;

        const debates = asyncArticles.map(a => {
          const counts = stanceCounts[a.id] ?? { pro: 0, con: 0, total: 0 };
          const proPercent = counts.total > 0 ? Math.round((counts.pro / counts.total) * 100) : 50;
          const conPercent = counts.total > 0 ? 100 - proPercent : 50;
          return {
            id: a.id,
            title: a.async_debate?.title || a.title,
            proPercent,
            conPercent,
            participants: counts.total,
            timeLeft: '進行中',
            tag: (a.hashtags && a.hashtags.length > 0) ? a.hashtags[0] : '綜合討論',
            image: a.async_debate?.bg_image || ((a.imgs && a.imgs.length > 0) ? a.imgs[0] : 'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?q=80&w=800&auto=format&fit=crop')
          };
        });
        setAsyncDebatesData(debates);
      } else {
        console.error(articlesSettled.reason);
      }
      setLoadingAsync(false);
    }
    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function refreshWaitingRooms() {
      const reqId = ++roomsRequestIdRef.current;
      const [roomsSettled, myRoomsSettled] = await Promise.allSettled([
        getWaitingRooms(),
        getMyWaitingRooms(),
      ]);
      if (cancelled || reqId !== roomsRequestIdRef.current) return;

      if (roomsSettled.status === 'fulfilled') {
        const { rooms, error } = roomsSettled.value;
        if (error) {
          setRoomsError(error);
        } else if (rooms) {
          setLiveRooms(rooms);
          setRoomsError(null);
        }
      } else {
        setRoomsError('無法載入等待中的辯論');
      }

      if (myRoomsSettled.status === 'fulfilled' && myRoomsSettled.value.rooms) {
        setMyWaitingRooms(myRoomsSettled.value.rooms);
      }
    }

    const channel = supabase
      .channel('debate_lobby_rooms')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'debate_rooms' },
        () => {
          if (cancelled) return;
          void refreshWaitingRooms();
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const handleMatchmaking = async () => {
    if (isMatchmaking) return;
    setIsMatchmaking(true);
    setMatchmakingError('');
    try {
      const res = await joinMatchmakingQueue(matchmakingStance);
      if (res.error) {
        setMatchmakingError(res.error);
      } else if (res.roomId) {
        setIsMatchmakingModalOpen(false);
        router.push(`/debate/${res.roomId}`);
      } else {
        setMatchmakingError('配對失敗，請稍後再試');
      }
    } catch {
      setMatchmakingError('隨機配對失敗，請稍後再試');
    } finally {
      setIsMatchmaking(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!title.trim()) {
      setErrorMsg('請輸入辯論主題');
      return;
    }
    if (isCreating) return;
    setIsCreating(true);
    setErrorMsg('');
    try {
      const res = await createDebateRoom(title, desc, stance, visibility);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.room) {
        router.push(`/debate/${res.room.id}`);
      }
    } catch {
      setErrorMsg('建立辯論失敗，請稍後再試');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    const normalizedCode = joinCode.trim().toUpperCase();
    if (!normalizedCode) {
      setJoinErrorMsg('請輸入邀請碼');
      return;
    }
    if (isJoining) return;
    setIsJoining(true);
    setJoinErrorMsg('');
    try {
      const res = await getRoomByInviteCode(normalizedCode);
      if (res.error) {
        setJoinErrorMsg(res.error);
      } else if (res.room) {
        router.push(`/debate/${res.room.id}?code=${encodeURIComponent(normalizedCode)}`);
      } else {
        setJoinErrorMsg('找不到該辯論');
      }
    } catch {
      setJoinErrorMsg('查詢邀請碼失敗，請稍後再試');
    } finally {
      setIsJoining(false);
    }
  };

  const formatInviteCodeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
    if (val.length > 9) val = val.slice(0, 9);
    
    // add dashes back
    if (val.length > 6) {
      val = `${val.slice(0,3)}-${val.slice(3,6)}-${val.slice(6)}`;
    } else if (val.length > 3) {
      val = `${val.slice(0,3)}-${val.slice(3)}`;
    }
    
    setJoinCode(val);
  };

  const handleNext = () => {
    if (asyncDebatesData.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % asyncDebatesData.length);
  };

  const handlePrev = () => {
    if (asyncDebatesData.length === 0) return;
    setActiveIndex((prev) => (prev - 1 + asyncDebatesData.length) % asyncDebatesData.length);
  };

  const showAsyncSection = !loadingAsync && asyncDebatesData.length > 0;

  return (
    <div className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-12 py-10 md:py-16 overflow-x-clip">
      {/* Async Debates Section (Carousel) */}
      {showAsyncSection && (
      <div>
        <div className="flex items-center justify-between mb-12">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded-full border border-primary/20">
                非同步辯論
              </div>
              <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em]">/ ASYNC SESSION</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter font-display">熱門議題交鋒</h2>
          </div>
          <Link
            href="/forum"
            className="hidden md:flex items-center gap-2 px-6 py-3 bg-primary/10 border border-primary/20 text-primary rounded-full font-bold hover:bg-primary/20 transition-all"
          >
            檢視全部議題 &rarr;
          </Link>
        </div>

        {/* Carousel Container */}
        <div className="relative w-full h-[450px] flex items-center justify-center mb-8">
            {asyncDebatesData.map((debate, index) => {
              // Calculate pseudo-circular wrapping
              let displayOffset = index - activeIndex;
              const length = asyncDebatesData.length;
              if (displayOffset > Math.floor(length / 2)) displayOffset -= length;
              if (displayOffset < -Math.floor(length / 2)) displayOffset += length;

            const isActive = displayOffset === 0;
            const isVisible = Math.abs(displayOffset) <= 2;
            const zIndex = 50 - Math.abs(displayOffset);
            
            if (!isVisible) return null;

            return (
              <div 
                key={debate.id}
                className="absolute transition-all duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
                style={{
                  transform: `translateX(${displayOffset * 105}%) scale(${isActive ? 1 : 0.85})`,
                  opacity: Math.abs(displayOffset) > 1 ? 0 : (isActive ? 1 : 0.6),
                  zIndex: zIndex,
                  width: 'min(100%, 400px)',
                  height: '400px'
                }}
              >
                <Link 
                  href={`/debate/async/${debate.id}`}
                  className="block w-full h-full relative rounded-[2rem] overflow-hidden group shadow-2xl"
                  style={{ pointerEvents: isActive ? 'auto' : 'none' }}
                >
                  {/* Background Image */}
                  {(() => {
                    const safeUrl = sanitizeUrl(debate.image, '#');
                    return (
                      <div 
                        className="absolute inset-0 bg-cover bg-center transition-transform duration-1000 group-hover:scale-110"
                        style={safeUrl !== '#' ? { backgroundImage: `url("${safeUrl}")` } : undefined}
                      />
                    );
                  })()}
                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent" />
                  
                  {/* Content */}
                  <div className="absolute inset-0 p-6 flex flex-col justify-between text-white z-10">
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        <span className="px-3 py-1 bg-white/20 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-widest rounded-full">
                          {debate.tag}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs text-white/90 font-bold bg-black/30 px-3 py-1 rounded-full backdrop-blur-md">
                          <Clock className="w-4 h-4" />
                          {debate.timeLeft}
                        </div>
                      </div>
                      <h3 className="text-2xl font-bold leading-tight mb-4 group-hover:text-secondary transition-colors line-clamp-3">
                        {debate.title}
                      </h3>
                    </div>
                    
                    <div>
                      {/* Progress Bar */}
                      <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden flex mb-3 backdrop-blur-sm">
                        <div className="h-full bg-primary transition-all duration-1000" style={{ width: `${debate.proPercent}%` }}></div>
                        <div className="h-full bg-error transition-all duration-1000" style={{ width: `${debate.conPercent}%` }}></div>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold text-white/80 mb-6 uppercase tracking-wider">
                        <span className="text-secondary">支持 {debate.proPercent}%</span>
                        <span className="text-error">反對 {debate.conPercent}%</span>
                      </div>

                      <div className="flex items-center justify-between text-sm text-white/80 border-t border-white/20 pt-4">
                        <span className="flex items-center gap-2"><Users className="text-white w-4 h-4" /> {debate.participants.toLocaleString()} 則論述</span>
                        <span className="text-xs font-bold text-white group-hover:translate-x-1 transition-transform bg-white/10 px-4 py-2 rounded-xl backdrop-blur-md">
                          參與論戰 &rarr;
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
          </div>

        {/* Carousel Controls */}
          {asyncDebatesData.length > 1 && (
          <div className="flex justify-center items-center gap-6">
            <button 
              onClick={handlePrev}
              aria-label="上一則議題"
              className="w-12 h-12 rounded-full bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 shadow-sm flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-zinc-800 hover:text-primary dark:hover:text-primary transition-all active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            
            <div className="flex gap-1">
              {asyncDebatesData.map((_, i) => (
                <button 
                  key={i} 
                  onClick={() => setActiveIndex(i)}
                  className="min-w-[28px] min-h-[44px] flex items-center justify-center group cursor-pointer"
                  aria-label={`Go to slide ${i + 1}`}
                >
                  <span className={`block h-2 rounded-full transition-all duration-300 ${i === activeIndex ? 'w-8 bg-primary' : 'w-2 bg-gray-300 dark:bg-gray-700 group-hover:bg-gray-400 dark:group-hover:bg-gray-600'}`} />
                </button>
              ))}
            </div>

            <button 
              onClick={handleNext}
              aria-label="下一則議題"
              className="w-12 h-12 rounded-full bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 shadow-sm flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-zinc-800 hover:text-primary dark:hover:text-primary transition-all active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
          )}
      </div>
      )}

      {/* Live Debate Lobby */}
      <div className={showAsyncSection ? 'mt-16 pt-16 border-t border-gray-200 dark:border-gray-800' : ''}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <span className="text-[10px] text-error font-bold uppercase tracking-[0.3em]">辯論大廳 / LIVE LOBBY</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter font-display">正在進行中的辯論</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/debate/spectate"
              className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 min-h-[44px] bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-sm md:text-base font-bold hover:bg-gray-200 dark:hover:bg-gray-700 transition-all"
            >
              <Eye className="w-5 h-5" />
              觀戰大廳
            </Link>
            <button
              onClick={openMatchmakingModal}
              className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm md:text-base font-bold hover:bg-primary/90 transition-all cursor-pointer"
            >
              <Shuffle className="w-5 h-5" />
              隨機配對
            </button>
            {!loadingRooms && (liveRooms.length > 0 || Boolean(roomsError)) && (
              <>
                <button 
                  onClick={openJoinModal}
                  className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 min-h-[44px] bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-sm md:text-base font-bold hover:bg-gray-200 dark:hover:bg-gray-700 transition-all cursor-pointer">
                  <Plus className="w-5 h-5" />
                  輸入邀請碼
                </button>
                <button 
                  onClick={openCreateModal}
                  className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 min-h-[44px] bg-primary/10 border border-primary/20 text-primary rounded-full text-sm md:text-base font-bold hover:bg-primary/20 transition-all cursor-pointer">
                  <PlusCircle className="w-5 h-5" />
                  開設新辯論
                </button>
              </>
            )}
          </div>
        </div>

        {/* My Waiting Rooms */}
        {myWaitingRooms.length > 0 && (
          <div className="mb-8 bg-white dark:bg-[#111111] border border-primary/25 dark:border-primary/30 rounded-[2rem] p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="text-base md:text-lg font-bold text-foreground font-display flex items-center gap-2">
                <Radio className="w-4 h-4 text-primary animate-pulse" />
                我的等待中房間
              </h3>
              <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">
                {myWaitingRooms.length} 間
              </span>
            </div>
            <div className="space-y-3">
              {myWaitingRooms.map((room) => {
                const isPrivate = room.visibility === 'private';
                return (
                  <div
                    key={room.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gray-50/80 dark:bg-white/[0.03] border border-gray-200/80 dark:border-gray-800"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base font-semibold text-foreground truncate">
                        {room.custom_topic_title || '無標題'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isPrivate
                              ? 'bg-gray-200/80 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          {isPrivate ? '私人' : '公開'}
                        </span>
                        {room.invite_code && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 text-foreground tracking-wider">
                            邀請碼：{room.invite_code}
                          </span>
                        )}
                      </div>
                    </div>
                    <Link
                      href={`/debate/${room.id}`}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-full bg-primary/10 border border-primary/20 text-primary text-xs sm:text-sm font-bold hover:bg-primary/20 transition-colors"
                    >
                      返回房間 / 取消
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Podium ELO Leaderboard */}
        <div className="mb-10 bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2rem] p-5 sm:p-6 md:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg md:text-xl font-bold text-foreground font-display flex items-center gap-2">
              <Trophy className="w-5 h-5 text-primary" />
              ELO 排行榜
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">CHAMPIONS PODIUM</span>
          </div>

          {loadingLeaderboard ? (
            <div className="py-10 flex items-center justify-center text-muted-foreground text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              載入排行榜中...
            </div>
          ) : leaderboardError ? (
            <p className="py-8 text-center text-xs font-bold text-error">{leaderboardError}</p>
          ) : leaderboard.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">尚無排行資料</p>
          ) : (
            <div>
              {/* Desktop 5-slot Olympic Podium (#4, #2, #1, #3, #5) */}
              <div className="hidden md:flex items-end justify-center gap-3 lg:gap-4 pt-4 border-b border-gray-200 dark:border-gray-800">
                {[3, 1, 0, 2, 4]
                  .filter((idx) => idx < leaderboard.length)
                  .map((idx) => {
                    const entry = leaderboard[idx];
                    const rank = idx + 1;
                    const displayName = entry.display_name || entry.username;
                    const pedestalClasses: Record<number, string> = {
                      1: 'bg-gradient-to-b from-primary/25 to-primary/10 border-primary/40 text-primary',
                      2: 'bg-gradient-to-b from-secondary/25 to-secondary/10 border-secondary/40 text-primary',
                      3: 'bg-gradient-to-b from-muted to-muted/50 border-gray-300 dark:border-gray-700 text-foreground',
                      4: 'bg-muted/60 dark:bg-white/[0.04] border-gray-200 dark:border-gray-800 text-muted-foreground',
                      5: 'bg-muted/40 dark:bg-white/[0.02] border-gray-200 dark:border-gray-800 text-muted-foreground',
                    };
                    const pedestalHeightsPx: Record<number, number> = {
                      1: 144,
                      2: 112,
                      3: 80,
                      4: 64,
                      5: 48,
                    };

                    return (
                      <Link
                        key={entry.user_id || `${entry.username}-${rank}`}
                        href={`/dashboard/${encodeURIComponent(entry.username)}`}
                        className="group flex-1 max-w-[180px] min-w-0 flex flex-col items-center text-center"
                      >
                        <div className="flex flex-col items-center gap-2 mb-3 w-full px-1">
                          <PodiumAvatar entry={entry} rank={rank} />
                          <div className="w-full min-w-0">
                            <p className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
                              {displayName}
                            </p>
                            <div className="flex items-center justify-center gap-1.5 text-xs mt-0.5">
                              <span className="font-mono font-bold text-primary">{entry.elo_rating}</span>
                              <span className="text-muted-foreground">· {entry.debate_wins} 勝</span>
                            </div>
                          </div>
                        </div>
                        <div
                          className={`w-full ${pedestalClasses[rank]} rounded-t-2xl border border-b-0 flex flex-col items-center justify-center transition-all duration-300 group-hover:brightness-105`}
                          style={{ height: `${pedestalHeightsPx[rank]}px` }}
                        >
                          <span className={`${rank === 1 ? 'text-2xl' : 'text-lg'} font-black font-mono`}>
                            #{rank}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
              </div>

              {/* Mobile Top 3 Podium (#2, #1, #3) + #4/#5 rows */}
              <div className="md:hidden">
                <div className="flex items-end justify-center gap-2.5 pt-4 border-b border-gray-200 dark:border-gray-800">
                  {[1, 0, 2]
                    .filter((idx) => idx < leaderboard.length)
                    .map((idx) => {
                      const entry = leaderboard[idx];
                      const rank = idx + 1;
                      const displayName = entry.display_name || entry.username;
                      const mobileClasses: Record<number, string> = {
                        1: 'bg-gradient-to-b from-primary/25 to-primary/10 border-primary/40 text-primary',
                        2: 'bg-gradient-to-b from-secondary/25 to-secondary/10 border-secondary/40 text-primary',
                        3: 'bg-gradient-to-b from-muted to-muted/50 border-gray-300 dark:border-gray-700 text-foreground',
                      };
                      const mobileHeightsPx: Record<number, number> = {
                        1: 112,
                        2: 80,
                        3: 64,
                      };

                      return (
                        <Link
                          key={entry.user_id || `${entry.username}-${rank}`}
                          href={`/dashboard/${encodeURIComponent(entry.username)}`}
                          className="group flex-1 min-w-0 max-w-[120px] flex flex-col items-center text-center"
                        >
                          <div className="flex flex-col items-center gap-1.5 mb-2.5 w-full px-0.5">
                            <PodiumAvatar entry={entry} rank={rank} />
                            <div className="w-full min-w-0">
                              <p className="text-xs font-bold text-foreground truncate group-hover:text-primary transition-colors">
                                {displayName}
                              </p>
                              <p className="text-[11px] font-mono font-bold text-primary">{entry.elo_rating}</p>
                              <p className="text-[10px] text-muted-foreground">{entry.debate_wins} 勝</p>
                            </div>
                          </div>
                          <div
                            className={`w-full ${mobileClasses[rank]} rounded-t-xl border border-b-0 flex items-center justify-center`}
                            style={{ height: `${mobileHeightsPx[rank]}px` }}
                          >
                            <span className="text-sm font-black font-mono">#{rank}</span>
                          </div>
                        </Link>
                      );
                    })}
                </div>

                {leaderboard.length > 3 && (
                  <div className="mt-4 space-y-2">
                    {leaderboard.slice(3).map((entry, offset) => {
                      const rank = offset + 4;
                      const displayName = entry.display_name || entry.username;
                      return (
                        <Link
                          key={entry.user_id || `${entry.username}-${rank}`}
                          href={`/dashboard/${encodeURIComponent(entry.username)}`}
                          className="group flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-muted/40 dark:bg-white/[0.03] border border-gray-100 dark:border-gray-800/80 hover:border-primary/40 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-muted text-muted-foreground text-xs font-black flex items-center justify-center shrink-0 font-mono">
                              {rank}
                            </span>
                            <PodiumAvatar entry={entry} rank={rank} compact />
                            <span className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
                              {displayName}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 text-xs">
                            <span className="text-muted-foreground">{entry.debate_wins} 勝</span>
                            <span className="font-mono font-bold text-primary">{entry.elo_rating}</span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {loadingRooms ? (
            <div className="col-span-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm">載入中...</p>
            </div>
          ) : roomsError ? (
            <div className="col-span-full min-h-[260px] rounded-[2rem] border border-error/30 bg-error/10 flex flex-col items-center justify-center gap-2 p-8 text-center text-error">
              <AlertCircle className="w-6 h-6" />
              <p className="text-sm font-bold">{roomsError}</p>
            </div>
          ) : liveRooms.length > 0 ? (
            liveRooms.map((room) => (
              <Link key={room.id} href={`/debate/${room.id}`} className="group flex flex-col h-full bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2rem] p-6 md:p-8 hover:-translate-y-2 hover:shadow-2xl hover:border-primary/40 dark:hover:border-primary/40 transition-all duration-500">
                <div className="flex justify-between items-start mb-6">
                  <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 text-muted-foreground text-[10px] font-bold uppercase tracking-widest rounded-full">自訂主題</span>
                  <div className="flex items-center gap-1.5 text-xs text-error font-bold">
                    <Radio className="w-4 h-4 animate-pulse" />
                    WAITING
                  </div>
                </div>
                <h3 className="text-xl font-semibold leading-tight mb-4 group-hover:text-primary transition-colors line-clamp-2 break-words">
                  {room.custom_topic_title || '無標題'}
                </h3>
                <p className="text-sm text-muted-foreground line-clamp-2 break-words mb-4">
                  {room.custom_topic_description || '無描述'}
                </p>
                <div className="flex items-center gap-4 text-sm text-muted-foreground mt-auto pt-4 border-t border-gray-100 dark:border-gray-800/80">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    <span className="text-xs">等待對手加入</span>
                  </div>
                </div>
              </Link>
            ))
          ) : (
            <div className="col-span-full min-h-[260px] rounded-[2rem] border border-dashed border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-white/[0.02] flex flex-col items-center justify-center gap-4 p-8 text-center text-muted-foreground">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <Radio className="w-6 h-6" />
              </div>
              <p>目前沒有等待中的辯論</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={openJoinModal}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-sm font-bold hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  輸入邀請碼
                </button>
                <button
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold hover:bg-primary/90 transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  開設新辯論
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Room Modal */}
      {isModalOpen && (
        <div
          onClick={closeCreateModal}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111111] rounded-[2rem] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 dark:border-gray-800 relative animate-in fade-in zoom-in duration-300"
          >
            <button 
              onClick={closeCreateModal} 
              aria-label="關閉建立辯論視窗"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="text-center mb-6 sm:mb-8">
              <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary/10 text-primary mb-3 sm:mb-4">
                <PlusCircle className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-2xl font-bold text-foreground font-display">開設自訂辯論</h3>
              <p className="text-sm text-muted-foreground mt-2">自訂主題與立場，等待對手加入</p>
            </div>
            
            <div className="space-y-5 sm:space-y-6 text-left">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">辯論主題</label>
                <input 
                  type="text" 
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="請輸入辯論主題..."
                  className="w-full px-4 py-3 text-base sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-foreground placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">辯論說明（選填）</label>
                <textarea 
                  rows={2} 
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="提供更多背景資訊..."
                  className="w-full px-4 py-3 text-base sm:text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-foreground placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none"
                ></textarea>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${stance === 'pro' ? 'border-primary bg-primary text-white dark:text-slate-950' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-primary/50 dark:hover:border-primary/50'}`}>
                  <input type="radio" name="stance" value="pro" checked={stance === 'pro'} onChange={() => setStance('pro')} className="hidden" />
                  正方（贊成）
                </label>
                <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${stance === 'con' ? 'border-error bg-error text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-error/50'}`}>
                  <input type="radio" name="stance" value="con" checked={stance === 'con'} onChange={() => setStance('con')} className="hidden" />
                  反方（反對）
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${visibility === 'public' ? 'border-primary bg-primary/5 text-primary' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-primary/50 dark:hover:border-primary/50'}`}>
                  <input type="radio" name="visibility" value="public" checked={visibility === 'public'} onChange={() => setVisibility('public')} className="hidden" />
                  公開（大廳可見）
                </label>
                <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${visibility === 'private' ? 'border-gray-800 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-200' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-400 dark:hover:border-gray-500'}`}>
                  <input type="radio" name="visibility" value="private" checked={visibility === 'private'} onChange={() => setVisibility('private')} className="hidden" />
                  私人（僅邀請碼）
                </label>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-error text-sm font-bold bg-error/10 p-3 rounded-lg">
                  <AlertCircle className="w-4 h-4" />
                  {errorMsg}
                </div>
              )}

              <PostingTermsNotice variant="compact" />

              <button 
                onClick={handleCreateRoom}
                disabled={isCreating}
                className="w-full py-4 bg-primary text-white dark:text-slate-950 rounded-full font-bold text-lg hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    建立中...
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-5 h-5" />
                    建立辯論
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Join Room Modal */}
      {isJoinModalOpen && (
        <div
          onClick={closeJoinModal}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111111] rounded-[2rem] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 dark:border-gray-800 relative animate-in fade-in zoom-in duration-300"
          >
            <button 
              onClick={closeJoinModal} 
              aria-label="關閉加入辯論視窗"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="text-center mb-6 sm:mb-8">
              <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 mb-3 sm:mb-4">
                <Plus className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-2xl font-bold text-foreground font-display">加入私人辯論</h3>
              <p className="text-sm text-muted-foreground mt-2">請輸入邀請碼</p>
            </div>
            
            <div className="space-y-6 text-left">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">邀請碼</label>
                <input 
                  type="text" 
                  value={joinCode}
                  onChange={formatInviteCodeInput}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinRoom()}
                  placeholder="例如: ABC-DEF-GHI"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-foreground placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-center tracking-widest font-mono text-lg"
                  maxLength={11}
                />
              </div>

              {joinErrorMsg && (
                <div className="flex items-center gap-2 text-error text-sm font-bold bg-error/10 p-3 rounded-lg">
                  <AlertCircle className="w-4 h-4" />
                  {joinErrorMsg}
                </div>
              )}

              <button 
                onClick={handleJoinRoom}
                disabled={isJoining}
                className="w-full py-4 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-full font-bold text-lg hover:bg-gray-800 dark:hover:bg-gray-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isJoining ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    加入中...
                  </>
                ) : (
                  <>
                    <Plus className="w-5 h-5" />
                    進入辯論
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Matchmaking Modal */}
      {isMatchmakingModalOpen && (
        <div
          onClick={closeMatchmakingModal}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111111] rounded-[2rem] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 dark:border-gray-800 relative animate-in fade-in zoom-in duration-300"
          >
            <button
              onClick={closeMatchmakingModal}
              aria-label="關閉隨機配對視窗"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="text-center mb-6 sm:mb-8">
              <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary/10 text-primary mb-3 sm:mb-4">
                <Shuffle className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-2xl font-bold text-foreground font-display">隨機配對辯論</h3>
              <p className="text-sm text-muted-foreground mt-2">選擇你的立場，立即加入或建立公開配對房間</p>
            </div>

            <div className="space-y-5 sm:space-y-6 text-left">
              <div>
                <span className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">選擇立場</span>
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${matchmakingStance === 'pro' ? 'border-primary bg-primary text-white dark:text-slate-950' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-primary/50 dark:hover:border-primary/50'}`}>
                    <input
                      type="radio"
                      name="matchmakingStance"
                      value="pro"
                      checked={matchmakingStance === 'pro'}
                      onChange={() => setMatchmakingStance('pro')}
                      className="hidden"
                    />
                    正方（贊成）
                  </label>
                  <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${matchmakingStance === 'con' ? 'border-error bg-error text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-error/50'}`}>
                    <input
                      type="radio"
                      name="matchmakingStance"
                      value="con"
                      checked={matchmakingStance === 'con'}
                      onChange={() => setMatchmakingStance('con')}
                      className="hidden"
                    />
                    反方（反對）
                  </label>
                </div>
              </div>

              {matchmakingError && (
                <div className="flex items-center gap-2 text-error text-sm font-bold bg-error/10 p-3 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {matchmakingError}
                </div>
              )}

              <button
                onClick={handleMatchmaking}
                disabled={isMatchmaking}
                className="w-full py-4 bg-primary text-white dark:text-slate-950 rounded-full font-bold text-lg hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isMatchmaking ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    配對中...
                  </>
                ) : (
                  <>
                    <Shuffle className="w-5 h-5" />
                    開始配對
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
