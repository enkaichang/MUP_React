'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
    <div className="pt-8 md:pt-12 pb-12 md:pb-20 px-3 md:px-6 max-w-4xl mx-auto min-h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black font-sans">
      <div className="mb-6 md:mb-8">
        <div className="flex items-center gap-3 mb-4">
          <Link href="/debate" aria-label="返回大廳" className="text-gray-500 hover:text-primary transition-colors inline-flex items-center gap-1.5 font-bold min-w-[44px] min-h-[44px] px-2 -ml-2">
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            <span className="hidden sm:inline">返回大廳</span>
          </Link>
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-primary mb-2 flex items-center gap-2">
          <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
          旁觀席
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base">
          選擇一場進行中的辯論，觀看雙方交鋒。旁觀者可投票支持正方或反方。
        </p>
      </div>

      {/* Join Spectate by Code */}
      <div className="bg-white dark:bg-zinc-900 p-4 md:p-6 mb-6 rounded-3xl border border-gray-200 dark:border-zinc-800 shadow-sm">
        <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
          <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
          輸入邀請碼旁觀房間
        </h2>
        <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400 mb-4">
          如果有辯手提供給你的 9 位邀請碼，可直接輸入進入該房間旁觀。
        </p>
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <input 
            type="text" 
            maxLength={11} 
            placeholder="例如：ABC-DEF-GHI"
            value={inviteCode}
            onChange={formatInviteCodeInput}
            onKeyDown={(e) => e.key === 'Enter' && handleJoinByCode()}
            className="w-full sm:flex-1 text-center sm:text-left text-lg font-mono font-bold tracking-widest px-4 py-2.5 rounded-xl border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-gray-900 dark:text-white uppercase placeholder:text-gray-400 placeholder:text-sm focus:outline-none focus:border-primary focus:bg-white dark:focus:bg-zinc-900 transition-colors"
          />
          <button 
            onClick={handleJoinByCode} 
            disabled={isJoiningByCode}
            className="bg-primary hover:bg-secondary text-white font-bold w-full sm:w-auto px-6 py-2.5 flex items-center justify-center gap-2 text-sm rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
            {isJoiningByCode ? '查詢中...' : '進入旁觀'}
          </button>
        </div>
        {joinCodeError && (
          <p className="mt-2.5 text-xs md:text-sm font-bold text-error">{joinCodeError}</p>
        )}
      </div>

      <div className="space-y-3 md:space-y-4">
        {loading ? (
          <div className="text-center py-8 md:py-10 text-gray-500 dark:text-gray-400 text-sm font-bold flex items-center justify-center gap-2">
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            正在載入辯論列表...
          </div>
        ) : roomsError ? (
          <div className="text-center py-10 bg-white dark:bg-zinc-900 rounded-2xl border border-error/25 p-6">
            <p className="text-error text-sm font-bold mb-4">{roomsError}</p>
            <button
              onClick={handleReloadRooms}
              className="inline-flex items-center min-h-[44px] bg-primary hover:bg-secondary text-white font-bold py-2 px-5 rounded-full text-sm transition-colors"
            >
              重新載入
            </button>
          </div>
        ) : activeRooms.length > 0 ? (
          activeRooms.map((room) => (
            <Link key={room.id} href={`/debate/spectate/${room.id}`} className="block">
              <div className="bg-white dark:bg-zinc-900 p-4 md:p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 hover:border-primary transition-all duration-300 shadow-sm cursor-pointer group">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="bg-primary/10 text-primary px-2.5 py-0.5 rounded text-xs font-bold truncate max-w-full">
                        {room.custom_topic_title || (room.topic_id ? `議題 #${room.topic_id}` : '即時辯論')}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-success font-bold bg-success/10 px-2 py-0.5 rounded shrink-0">
                        <svg className="w-3 h-3 animate-pulse" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
                        進行中
                      </span>
                    </div>
                    <div className="flex items-center gap-2 md:gap-3 text-sm min-w-0 max-w-full">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                        <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-white dark:text-slate-950 text-xs font-black shrink-0">正</div>
                        <span className="font-bold text-gray-900 dark:text-white truncate min-w-0">{room.pro_username}</span>
                        <span className="text-xs text-gray-500 hidden md:inline font-bold shrink-0">（正方）</span>
                      </div>
                      <span className="text-gray-300 dark:text-zinc-700 font-black uppercase tracking-widest text-xs md:text-sm shrink-0">vs</span>
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                        <div className="w-6 h-6 rounded-full bg-gray-600 flex items-center justify-center text-white text-xs font-black shrink-0">反</div>
                        <span className="font-bold text-gray-900 dark:text-white truncate min-w-0">{room.con_username}</span>
                        <span className="text-xs text-gray-500 hidden md:inline font-bold shrink-0">（反方）</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-gray-500 font-bold flex items-center gap-1">
                      <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                      <span className="hidden sm:inline">
                        {room.current_turn === 'pro' ? room.pro_username : room.current_turn === 'con' ? room.con_username : '進行中'}
                      </span>
                      <span className="sm:hidden">發言中</span>
                    </span>
                    <svg className="w-5 h-5 text-gray-400 group-hover:text-primary transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </div>
                </div>
              </div>
            </Link>
          ))
        ) : (
          <div className="text-center py-12 md:py-16">
            <svg className="w-12 h-12 text-gray-300 dark:text-zinc-700 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <p className="text-gray-500 dark:text-gray-400 text-sm font-bold">目前沒有進行中的辯論</p>
            <Link href="/debate" className="mt-6 inline-flex items-center min-h-[44px] bg-primary hover:bg-secondary text-white font-bold py-2.5 px-6 rounded-full transition-colors shadow-sm">
              前往配對大廳
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
