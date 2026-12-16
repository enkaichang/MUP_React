'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Users, Clock, Plus, PlusCircle, Radio, ChevronLeft, ChevronRight, X, AlertCircle, Loader2
} from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { getWaitingRooms, createDebateRoom, getRoomByInviteCode, type DebateRoomData } from '@/app/actions/debate';
import { getArticles } from '@/app/actions/article';
import { sanitizeUrl } from '@/utils/url';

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
  const [activeIndex, setActiveIndex] = useState(0);
  const [asyncDebatesData, setAsyncDebatesData] = useState<AsyncDebateCard[]>([]);
  const [loadingAsync, setLoadingAsync] = useState(true);
  
  // Live rooms state
  const [liveRooms, setLiveRooms] = useState<DebateRoomData[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);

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

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      const [roomsSettled, articlesSettled] = await Promise.allSettled([
        getWaitingRooms(),
        getArticles(),
      ]);

      if (cancelled) return;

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
      setLoadingRooms(false);

      if (articlesSettled.status === 'fulfilled') {
        const articles = articlesSettled.value;
        const debates = articles
          .filter(a => a.async_debate)
          .map(a => ({
            id: a.id,
            title: a.async_debate!.title,
            proPercent: 50,
            conPercent: 50,
            participants: a.views || 0,
            timeLeft: '進行中',
            tag: (a.hashtags && a.hashtags.length > 0) ? a.hashtags[0] : '綜合討論',
            image: (a.imgs && a.imgs.length > 0) ? a.imgs[0] : 'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?q=80&w=800&auto=format&fit=crop'
          }));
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
          <button className="hidden md:flex items-center gap-2 px-6 py-3 bg-primary/10 border border-primary/20 text-primary rounded-full font-bold hover:bg-primary/20 transition-all cursor-pointer">
            檢視全部議題 &rarr;
          </button>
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
                      <h3 className="text-2xl font-bold leading-tight mb-4 group-hover:text-blue-200 transition-colors line-clamp-3">
                        {debate.title}
                      </h3>
                    </div>
                    
                    <div>
                      {/* Progress Bar */}
                      <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden flex mb-3 backdrop-blur-sm">
                        <div className="h-full bg-blue-500 transition-all duration-1000" style={{ width: `${debate.proPercent}%` }}></div>
                        <div className="h-full bg-red-500 transition-all duration-1000" style={{ width: `${debate.conPercent}%` }}></div>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold text-white/80 mb-6 uppercase tracking-wider">
                        <span className="text-blue-300">支持 {debate.proPercent}%</span>
                        <span className="text-red-300">反對 {debate.conPercent}%</span>
                      </div>

                      <div className="flex items-center justify-between text-sm text-white/80 border-t border-white/20 pt-4">
                        <span className="flex items-center gap-2"><Users className="text-white w-4 h-4" /> {debate.participants.toLocaleString()} 人參與</span>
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error"></span>
              </span>
              <span className="text-[10px] text-error font-bold uppercase tracking-[0.3em]">辯論大廳 / LIVE LOBBY</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter font-display">正在進行中的辯論</h2>
          </div>
          {!loadingRooms && liveRooms.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <button 
                onClick={() => setIsJoinModalOpen(true)}
                className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-sm md:text-base font-bold hover:bg-gray-200 dark:hover:bg-gray-700 transition-all cursor-pointer">
                <Plus className="w-5 h-5" />
                輸入邀請碼
              </button>
              <button 
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 px-5 py-2.5 md:px-6 md:py-3 bg-primary/10 border border-primary/20 text-primary rounded-full text-sm md:text-base font-bold hover:bg-primary/20 transition-all cursor-pointer">
                <PlusCircle className="w-5 h-5" />
                開設新辯論
              </button>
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
            <div className="col-span-full min-h-[260px] rounded-[2rem] border border-red-200/60 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20 flex flex-col items-center justify-center gap-2 p-8 text-center text-red-500">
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
                  onClick={() => setIsJoinModalOpen(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-sm font-bold hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  輸入邀請碼
                </button>
                <button
                  onClick={() => setIsModalOpen(true)}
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
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111111] rounded-[2rem] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 dark:border-gray-800 relative animate-in fade-in zoom-in duration-300"
          >
            <button 
              onClick={() => setIsModalOpen(false)} 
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
                <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl border-2 text-sm font-bold cursor-pointer transition-all ${stance === 'con' ? 'border-red-500 bg-red-500 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-red-500/50 dark:hover:border-red-500/50'}`}>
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
                <div className="flex items-center gap-2 text-red-500 text-sm font-bold bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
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
          onClick={() => setIsJoinModalOpen(false)}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111111] rounded-[2rem] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 dark:border-gray-800 relative animate-in fade-in zoom-in duration-300"
          >
            <button 
              onClick={() => setIsJoinModalOpen(false)} 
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
                  placeholder="例如: ABC-DEF-GHI"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-foreground placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-center tracking-widest font-mono text-lg"
                  maxLength={11}
                />
              </div>

              {joinErrorMsg && (
                <div className="flex items-center gap-2 text-red-500 text-sm font-bold bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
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
    </div>
  );
}
