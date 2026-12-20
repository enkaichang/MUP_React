'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Eye,
  KeyRound,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { getActivePublicRooms, getRoomByInviteCode } from '@/app/actions/debate';

interface ActivePublicRoom {
  id: string;
  topic_id: string | null;
  custom_topic_title: string | null;
  pro_username: string;
  con_username: string;
  current_turn: string | null;
  phase: string | null;
  status: string;
}

export default function DebateSpectatePage() {
  const router = useRouter();
  const [inviteCode, setInviteCode] = useState('');
  const [activeRooms, setActiveRooms] = useState<ActivePublicRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchActiveRooms = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const res = await getActivePublicRooms();
      if (isCancelled?.() || !isMountedRef.current) return;
      if (res.error) {
        setRoomsError(res.error);
        setActiveRooms([]);
      } else {
        setRoomsError(null);
        setActiveRooms(res.rooms || []);
      }
    } catch {
      if (isCancelled?.() || !isMountedRef.current) return;
      setRoomsError('無法載入進行中的辯論列表，請稍後再試');
      setActiveRooms([]);
    } finally {
      if (!isCancelled?.() && isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const handleReloadRooms = useCallback(() => {
    setLoading(true);
    setRoomsError(null);
    void fetchActiveRooms();
  }, [fetchActiveRooms]);

  useEffect(() => {
    let cancelled = false;
    async function loadOnMount() {
      await Promise.resolve();
      if (cancelled) return;
      await fetchActiveRooms(() => cancelled);
    }
    void loadOnMount();
    return () => {
      cancelled = true;
    };
  }, [fetchActiveRooms]);

  const formatInviteCodeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (val.length > 3 && val.length <= 6) {
      val = val.slice(0, 3) + '-' + val.slice(3);
    } else if (val.length > 6) {
      val = val.slice(0, 3) + '-' + val.slice(3, 6) + '-' + val.slice(6, 9);
    }
    setInviteCode(val);
    if (joinCodeError) setJoinCodeError(null);
  };

  const handleJoinByCode = async () => {
    const normalizedCode = inviteCode.trim().toUpperCase();
    if (!normalizedCode) {
      setJoinCodeError('請輸入邀請碼');
      return;
    }
    if (isJoiningByCode) return;
    setIsJoiningByCode(true);
    setJoinCodeError(null);
    try {
      const res = await getRoomByInviteCode(normalizedCode);
      if (res.error) {
        setJoinCodeError(res.error);
      } else if (res.room) {
        if (res.room.visibility === 'private') {
          setJoinCodeError('此為私人辯論房間，僅限受邀辯論者參與，不開放非參與者旁觀。');
          return;
        }
        router.push('/debate/spectate/' + res.room.id);
      } else {
        setJoinCodeError('找不到該房間');
      }
    } catch {
      setJoinCodeError('查詢邀請碼失敗，請稍後再試');
    } finally {
      setIsJoiningByCode(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-73px)] bg-background text-foreground font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 pt-8 md:pt-14 pb-16 md:pb-24">
        {/* Header */}
        <div className="mb-8 md:mb-12">
          <Link
            href="/debate"
            aria-label="返回辯論大廳"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-primary transition-colors min-h-[44px] px-2 -ml-2 mb-3"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>返回辯論大廳</span>
          </Link>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-primary font-bold tracking-[0.3em] uppercase text-[10px]">
                <Eye className="w-3.5 h-3.5" />
                <span>LIVE SPECTATE ARENA</span>
              </div>
              <h1 className="text-3xl md:text-5xl font-black font-display tracking-tighter text-foreground">
                旁觀席
              </h1>
              <p className="text-muted-foreground text-sm md:text-base max-w-2xl">
                選擇一場進行中的公開辯論觀看雙方交鋒，並為支持的一方投下旁觀者選票。
              </p>
            </div>

            <div className="flex items-center gap-3 self-start md:self-auto">
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-muted border border-gray-200 dark:border-gray-800 text-xs font-bold text-foreground">
                <Radio className={`w-3.5 h-3.5 text-success ${activeRooms.length > 0 ? 'animate-pulse' : ''}`} />
                {loading ? '載入中...' : `${activeRooms.length} 場進行中`}
              </span>
              <button
                type="button"
                onClick={handleReloadRooms}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-full bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 text-xs md:text-sm font-bold text-foreground hover:border-primary/60 hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                重新整理
              </button>
            </div>
          </div>
        </div>

        {/* Desktop 8 : 4 Balanced Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Active Public Debate Rooms */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg md:text-xl font-bold font-display tracking-tight text-foreground">
                進行中的公開辯論
              </h2>
              <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-muted-foreground">
                PUBLIC ROOMS
              </span>
            </div>

            {loading ? (
              <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2rem] py-16 px-6 text-center text-muted-foreground text-sm font-bold flex items-center justify-center gap-2.5 shadow-sm">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                正在載入辯論列表...
              </div>
            ) : roomsError ? (
              <div className="bg-background dark:bg-[#111111] rounded-[2rem] border border-error/25 py-14 px-6 text-center shadow-sm">
                <p className="text-error text-sm font-bold mb-5">{roomsError}</p>
                <button
                  type="button"
                  onClick={handleReloadRooms}
                  className="inline-flex items-center gap-2 min-h-[44px] bg-primary hover:bg-primary/90 text-white dark:text-slate-950 font-bold py-2.5 px-6 rounded-full text-sm transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  重新載入
                </button>
              </div>
            ) : activeRooms.length > 0 ? (
              <div className="space-y-4">
                {activeRooms.map((room) => (
                  <Link key={room.id} href={`/debate/spectate/${room.id}`} className="block group">
                    <div className="bg-background dark:bg-[#111111] p-5 md:p-6 rounded-[2rem] border border-gray-200 dark:border-gray-800 hover:border-primary/60 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 shadow-sm">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="flex-1 min-w-0 space-y-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold truncate max-w-full">
                              {room.custom_topic_title || (room.topic_id ? `議題 #${room.topic_id}` : '即時辯論')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-success font-bold bg-success/10 px-2.5 py-1 rounded-full shrink-0">
                              <Radio className="w-3 h-3 animate-pulse" />
                              進行中
                            </span>
                            {(room.phase === 'opening' || room.phase === 'cross_exam' || room.phase === 'closing') && (
                              <span className="text-xs font-bold text-muted-foreground bg-muted border border-gray-200 dark:border-gray-800 px-2.5 py-1 rounded-full shrink-0">
                                {room.phase === 'opening' ? '申論' : room.phase === 'cross_exam' ? '質詢' : '結論'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 md:gap-3 text-sm min-w-0 max-w-full">
                            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
                              <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-white dark:text-slate-950 text-xs font-black shrink-0">
                                正
                              </div>
                              <span className="font-bold text-foreground truncate min-w-0">{room.pro_username}</span>
                              <span className="text-xs text-muted-foreground hidden md:inline font-medium shrink-0">（正方）</span>
                            </div>
                            <span className="text-muted-foreground/50 font-black uppercase tracking-widest text-xs md:text-sm shrink-0">
                              vs
                            </span>
                            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
                              <div className="w-7 h-7 rounded-full bg-muted border border-gray-200 dark:border-gray-800 flex items-center justify-center text-foreground text-xs font-black shrink-0">
                                反
                              </div>
                              <span className="font-bold text-foreground truncate min-w-0">{room.con_username}</span>
                              <span className="text-xs text-muted-foreground hidden md:inline font-medium shrink-0">（反方）</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                          <span className="text-xs text-muted-foreground font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted">
                            <Mic className="w-3.5 h-3.5 text-primary" />
                            <span className="hidden sm:inline">
                              {room.current_turn === 'pro' ? room.pro_username : room.current_turn === 'con' ? room.con_username : '進行中'}
                            </span>
                            <span className="sm:hidden">發言中</span>
                          </span>
                          <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="bg-background dark:bg-[#111111] border border-dashed border-gray-200 dark:border-gray-800 rounded-[2.5rem] py-16 md:py-20 px-6 text-center shadow-sm">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-4 text-muted-foreground">
                  <Clock className="w-7 h-7" />
                </div>
                <p className="text-foreground font-bold text-base mb-1.5">目前沒有進行中的公開辯論</p>
                <p className="text-muted-foreground text-sm max-w-md mx-auto mb-6">
                  您可以前往辯論大廳發起新對戰，或於右側輸入邀請碼加入旁觀。
                </p>
                <Link
                  href="/debate"
                  className="inline-flex items-center justify-center min-h-[44px] bg-primary hover:bg-primary/90 text-white dark:text-slate-950 font-bold py-2.5 px-6 rounded-full text-sm transition-colors shadow-sm"
                >
                  前往辯論大廳
                </Link>
              </div>
            )}
          </div>

          {/* Right Sticky Sidebar: Join Spectate by Invite Code */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="bg-background dark:bg-[#111111] p-6 md:p-7 rounded-[2rem] border border-gray-200 dark:border-gray-800 shadow-sm space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-primary text-[10px] font-bold tracking-[0.3em] uppercase">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>INVITE ACCESS</span>
                </div>
                <h2 className="text-lg md:text-xl font-bold font-display text-foreground">
                  輸入邀請碼旁觀房間
                </h2>
                <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
                  若有辯手提供 9 位公開房邀請碼，可直接輸入快速進入旁觀席。
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  maxLength={11}
                  aria-label="輸入 9 位旁觀邀請碼"
                  placeholder="例如：ABC-DEF-GHI"
                  value={inviteCode}
                  onChange={formatInviteCodeInput}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinByCode()}
                  className="w-full font-mono text-lg font-bold tracking-widest text-center px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-800 bg-muted dark:bg-[#161616] text-foreground uppercase placeholder:text-muted-foreground placeholder:text-sm focus:outline-none focus:border-primary focus:bg-background dark:focus:bg-[#111111] transition-colors"
                />
                <button
                  type="button"
                  onClick={handleJoinByCode}
                  disabled={isJoiningByCode}
                  className="w-full min-h-[44px] bg-primary hover:bg-primary/90 text-white dark:text-slate-950 font-bold py-3 px-6 flex items-center justify-center gap-2 text-sm rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isJoiningByCode ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                  {isJoiningByCode ? '查詢中...' : '進入旁觀'}
                </button>
              </div>

              {joinCodeError && (
                <p className="text-xs md:text-sm font-bold text-error bg-error/10 border border-error/25 rounded-2xl px-4 py-3">
                  {joinCodeError}
                </p>
              )}

              <div className="pt-4 border-t border-gray-200 dark:border-gray-800 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
                <p>• 旁觀者可於賽事期間進行即時互動與陣營投票。</p>
                <p>• 私人辯論房間僅限受邀辯手進入，不開放旁觀。</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
