'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/utils/supabase/client';
import { getUserArticles, getUserDebatePosts, deleteArticle } from '@/app/actions/article';
import { getUserAvatarMetadata, getUserInfoById, updateUserAvatar } from '@/app/actions/user';
import { markAllAsRead } from '@/app/actions/notification';
import { sanitizeUrl } from '@/utils/url';
import type { Article, AsyncDebatePost, Notification } from '@/types/supabase';
import { useParams, useRouter } from 'next/navigation';

type DashboardDebatePost = AsyncDebatePost & { article_title?: string };

interface DashboardUserData {
  username?: string;
  name: string;
  role: string;
  initial: string;
  avatarType: 'character' | 'emoji' | 'google' | 'default';
  avatarValue: string;
  avatarUrl: string;
  hasGoogleAvatar: boolean;
  stats: {
    articles: number;
    views: number;
    likes: number;
    debateRank: string;
    debateElo: number;
    wins: number;
    losses: number;
    draws: number;
    streak: number;
  };
}

function getRankName(elo: number) {
  if (elo > 1800) return '倚天答辯';
  if (elo > 1600) return '無敵垃圾桶';
  if (elo > 1400) return '主席的暫停';
  if (elo > 1200) return '禿子的月亮';
  return '拍桌有用嗎';
}

export default function DashboardPage() {
  const params = useParams();
  const router = useRouter();
  const targetUserId = params?.id?.[0] ? decodeURIComponent(params.id[0] as string) : undefined;
  
  const [activeTab, setActiveTab] = useState<'authored' | 'liked' | 'debates'>('authored');
  const [debatePosts, setDebatePosts] = useState<DashboardDebatePost[]>([]);
  const [view, setView] = useState<'dashboard' | 'notifications'>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [userData, setUserData] = useState<DashboardUserData | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [isEditAvatarModalOpen, setIsEditAvatarModalOpen] = useState(false);
  const [editAvatarType, setEditAvatarType] = useState<'character' | 'emoji' | 'google' | 'default'>('default');
  const [editAvatarValue, setEditAvatarValue] = useState('');
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!isMobileSidebarOpen && !isEditAvatarModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditAvatarModalOpen && !isUpdatingAvatar) {
          setIsEditAvatarModalOpen(false);
        } else if (isMobileSidebarOpen) {
          setIsMobileSidebarOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileSidebarOpen, isEditAvatarModalOpen, isUpdatingAvatar]);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      try {
        const supabase = createClient();

        const { data: { user } } = await supabase.auth.getUser();

        let finalUserId: string = targetUserId || '';
        let currentUserEmail = '';

        if (!finalUserId) {
          if (!user) {
            router.replace('/login');
            return;
          }
          finalUserId = user.id;
          currentUserEmail = user.email || '';
        }

        let profile = null;

        if (finalUserId) {
          profile = await getUserInfoById(finalUserId);
          if (profile?.user_id) {
            finalUserId = profile.user_id;
          }
        }

        if (!profile && targetUserId) {
          router.replace('/404');
          return;
        }

        const ownProfile = Boolean(user && user.id === finalUserId);
        if (!mounted) return;
        setIsOwnProfile(ownProfile);

        const userArticles = (await getUserArticles(profile?.username || finalUserId)) as Article[];

        let totalViews = 0;
        let totalLikes = 0;
        userArticles.forEach((a) => {
          totalViews += (a.views || 0);
          totalLikes += (a.likes?.length || 0);
        });

        let userAvatarMeta = null;
        if (finalUserId) {
          userAvatarMeta = await getUserAvatarMetadata(finalUserId);
        }
        const rawAvatarType = userAvatarMeta?.avatar_type;
        const avatarType: DashboardUserData['avatarType'] =
          rawAvatarType === 'character' || rawAvatarType === 'emoji' || rawAvatarType === 'google' || rawAvatarType === 'default'
            ? rawAvatarType
            : 'default';
        const avatarValue = userAvatarMeta?.avatar_value || '';
        const avatarUrl = sanitizeUrl(userAvatarMeta?.avatar_url, '');

        if (!mounted) return;
        setUserData({
          username: profile?.username,
          name: profile?.username || profile?.display_name || currentUserEmail?.split('@')[0] || 'User',
          role: profile?.is_official ? '官方帳號' : '一般帳號',
          initial: (profile?.username || profile?.display_name || currentUserEmail || 'U')[0].toUpperCase(),
          avatarType,
          avatarValue,
          avatarUrl,
          hasGoogleAvatar: Boolean(avatarUrl),
          stats: {
            articles: userArticles.length,
            views: totalViews,
            likes: totalLikes,
            debateRank: getRankName(profile?.elo_rating || 1000),
            debateElo: profile?.elo_rating || 1000,
            wins: profile?.debate_wins || 0,
            losses: profile?.debate_losses || 0,
            draws: profile?.debate_draws || 0,
            streak: 0
          }
        });
        setArticles(userArticles);

        // Fetch user's async debate posts
        const userDebatePosts = (await getUserDebatePosts(profile?.username || finalUserId)) as DashboardDebatePost[];
        if (!mounted) return;
        setDebatePosts(userDebatePosts);

        // Fetch notifications only for own profile
        if (ownProfile) {
          const { data: notifs } = await supabase
            .from('notifications')
            .select('*')
            .eq('user_id', finalUserId)
            .order('created_at', { ascending: false })
            .limit(50);
          if (mounted) {
            setNotifications((notifs as Notification[]) || []);
          }
        } else if (mounted) {
          setNotifications([]);
        }
      } catch (err: unknown) {
        console.error('Error loading dashboard data:', err);
        if (mounted) {
          setLoadError('載入個人儀表板資料失敗，請稍後再試');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, [targetUserId, router]);

  const handleDelete = async (id: string) => {
    if (!confirm('確定要刪除這篇文章嗎？')) return;
    const res = await deleteArticle(id);
    if (res.error) {
      alert('刪除失敗：' + res.error);
    } else {
      setArticles(articles.filter(a => a.id !== id));
    }
  };

  const handleShare = () => {
    const profileUrl = `${window.location.origin}/dashboard/${userData?.username || ''}`;
    navigator.clipboard.writeText(profileUrl);
    alert('已複製主頁連結！');
  };

  const handleSaveAvatar = async () => {
    if (!userData) return;
    setIsUpdatingAvatar(true);
    if (editAvatarType === 'character') {
      const charArray = Array.from(editAvatarValue.trim());
      if (charArray.length !== 1) {
        alert('只能輸入一個非空白字元或單一 Emoji！');
        setIsUpdatingAvatar(false);
        return;
      }
    }
    
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const res = await updateUserAvatar(user.id, editAvatarType, editAvatarValue);
      if (res.error) {
        alert('更新失敗：' + res.error);
      } else {
        alert('頭像已更新！');
        setUserData({
          ...userData,
          avatarType: editAvatarType,
          avatarValue: editAvatarValue
        });
        setIsEditAvatarModalOpen(false);
        window.location.reload();
      }
    }
    setIsUpdatingAvatar(false);
  };

  const handleMarkAllAsRead = async () => {
    if (isMarkingRead) return;
    setIsMarkingRead(true);
    try {
      const ok = await markAllAsRead();
      if (ok) {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      } else {
        alert('標記已讀失敗，請稍後再試');
      }
    } finally {
      setIsMarkingRead(false);
    }
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center bg-background font-sans text-muted-foreground">載入中...</div>;
  if (!userData) return <div className="min-h-screen flex items-center justify-center bg-background font-sans text-muted-foreground">{loadError || '無法載入使用者資料'}</div>;

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-background font-sans">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-64 fixed left-0 top-[73px] h-[calc(100vh-73px)] overflow-y-auto bg-background dark:bg-[#111111] border-r border-gray-200 dark:border-gray-800 flex-col py-6 px-4 z-50">
        <nav className="flex flex-col gap-2" aria-label="儀表板導覽">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold ${view === 'dashboard' ? 'bg-primary text-white dark:text-slate-950 shadow-md shadow-primary/20' : 'text-muted-foreground hover:bg-gray-100 dark:hover:bg-gray-800'}`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            總覽儀表板
          </button>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setView('notifications')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold relative ${view === 'notifications' ? 'bg-primary text-white dark:text-slate-950 shadow-md shadow-primary/20' : 'text-muted-foreground hover:bg-gray-100 dark:hover:bg-gray-800'}`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
              通知中心
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full" aria-label={`有 ${unreadCount} 則未讀通知`}></span>
              )}
            </button>
          )}
        </nav>
      </aside>

      {/* Mobile Header & Hamburger */}
      <div className="lg:hidden w-full h-12 bg-background dark:bg-[#111111] border-b border-gray-200 dark:border-gray-800 flex items-center justify-between px-4">
        <span className="text-sm font-bold text-foreground">
          {view === 'dashboard' ? '總覽儀表板' : '通知中心'}
        </span>
        <button type="button" onClick={() => setIsMobileSidebarOpen(true)} aria-label="開啟選單" className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2 text-muted-foreground relative">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          {isOwnProfile && unreadCount > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full" aria-hidden="true"></span>
          )}
        </button>
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-[110] flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsMobileSidebarOpen(false)}></div>
          <aside role="dialog" aria-modal="true" aria-label="儀表板選單" className="relative w-64 h-[100dvh] overflow-y-auto bg-white/75 dark:bg-[#111111]/75 backdrop-blur-xl border-r border-gray-200/50 dark:border-gray-800/50 shadow-2xl flex flex-col py-6 px-4">
            <button type="button" onClick={() => setIsMobileSidebarOpen(false)} aria-label="關閉選單" className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-muted-foreground">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            <div className="flex items-center gap-3 mb-10 px-2 mt-4">
              <Image src="/logo.png" alt="logo" width={40} height={40} className="rounded-full" />
              <div className="flex flex-col">
                <span className="font-black text-sm text-primary">數學無法黨</span>
                <span className="text-[10px] font-bold text-muted-foreground">MATHEMATIC UNSTOPPABLE</span>
              </div>
            </div>
            <nav className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => { setView('dashboard'); setIsMobileSidebarOpen(false); }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold ${view === 'dashboard' ? 'bg-primary text-white dark:text-slate-950' : 'text-muted-foreground'}`}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                總覽儀表板
              </button>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => { setView('notifications'); setIsMobileSidebarOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold relative ${view === 'notifications' ? 'bg-primary text-white dark:text-slate-950' : 'text-muted-foreground'}`}
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                  通知中心
                  {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full" aria-label={`有 ${unreadCount} 則未讀通知`}></span>
                  )}
                </button>
              )}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:ml-64 pt-6 lg:pt-10 px-4 md:px-8 pb-12 max-w-7xl mx-auto w-full">
        {view === 'dashboard' ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
              <div className="min-w-0 w-full sm:w-auto">
                <h1 className="text-3xl font-black text-foreground tracking-tight break-words">
                  {isOwnProfile ? `歡迎回來，${userData.name}` : `${userData.name} 的個人主頁`}
                </h1>
                <p className="text-muted-foreground mt-2 text-sm">
                  {isOwnProfile ? '這是您的個人儀表板摘要。' : '查看使用者的公開資訊。'}
                </p>
              </div>
              <div className="flex items-center gap-2 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 px-4 py-2 rounded-xl shadow-sm">
                <svg className="w-5 h-5 text-primary" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                <span className="text-sm font-bold text-foreground">{userData.role}</span>
              </div>
            </header>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
              <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-md">發布文章</span>
                </div>
                <div className="text-3xl font-black text-foreground mb-1">{userData.stats.articles}</div>
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">總計數</div>
              </div>
              <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-md">總觀看</span>
                </div>
                <div className="text-3xl font-black text-foreground mb-1">{userData.stats.views.toLocaleString()}</div>
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">總計數</div>
              </div>
              <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-md">總獲讚</span>
                </div>
                <div className="text-3xl font-black text-foreground mb-1">{userData.stats.likes.toLocaleString()}</div>
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">總計數</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column - Articles */}
              <div className="lg:col-span-8 min-w-0 flex flex-col gap-6">
                <div role="tablist" aria-label="個人內容分類" className="flex items-center bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-1.5 rounded-full w-max max-w-full overflow-x-auto shadow-sm">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'authored'}
                    onClick={() => setActiveTab('authored')}
                    className={`flex items-center justify-center gap-2 px-4 sm:px-6 min-h-[44px] py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 transition-all ${activeTab === 'authored' ? 'bg-primary text-white dark:text-slate-950 shadow-md' : 'text-muted-foreground hover:text-gray-900 dark:hover:text-white'}`}
                  >
                    發布文章
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'debates'}
                    onClick={() => setActiveTab('debates')}
                    className={`flex items-center justify-center gap-2 px-4 sm:px-6 min-h-[44px] py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 transition-all ${activeTab === 'debates' ? 'bg-primary text-white dark:text-slate-950 shadow-md' : 'text-muted-foreground hover:text-gray-900 dark:hover:text-white'}`}
                  >
                    辯論投稿
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'liked'}
                    onClick={() => setActiveTab('liked')}
                    className={`flex items-center justify-center gap-2 px-4 sm:px-6 min-h-[44px] py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 transition-all ${activeTab === 'liked' ? 'bg-primary text-white dark:text-slate-950 shadow-md' : 'text-muted-foreground hover:text-gray-900 dark:hover:text-white'}`}
                  >
                    按讚收藏
                  </button>
                </div>

                <div className="space-y-4">
                  {activeTab === 'authored' && (
                    articles.length === 0 ? (
                      <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                        <svg className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" /></svg>
                        <p className="text-lg font-bold text-foreground mb-2">尚未發布任何文章</p>
                        <p className="text-sm text-muted-foreground mb-6">發表的文章將會顯示在此處。</p>
                        {isOwnProfile && (
                          <Link href="/forum" className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white dark:text-slate-950 rounded-xl text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
                            前往論壇
                          </Link>
                        )}
                      </div>
                    ) : articles.map((article) => (
                      <div key={article.id} className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-shadow group">
                        <div className="flex justify-between items-center gap-2 mb-3">
                          <span className="text-xs font-medium text-muted-foreground">{new Date(article.date).toLocaleDateString()}</span>
                          {isOwnProfile && (
                            <div className="flex gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity shrink-0">
                              <Link href={`/forum/edit/${article.id}`} aria-label="編輯文章" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-muted-foreground hover:text-primary bg-gray-50 dark:bg-gray-800 hover:bg-primary/10 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                              </Link>
                              <button type="button" onClick={() => handleDelete(article.id)} aria-label="刪除文章" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-muted-foreground hover:text-red-600 bg-gray-50 dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                              </button>
                            </div>
                          )}
                        </div>
                        <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">
                          <Link href={`/forum/${article.id}`}>{article.title}</Link>
                        </h3>
                        <p className="text-sm text-muted-foreground mb-6 line-clamp-2 break-words">
                          {article.ai_summary || (article.content ? article.content.replace(/<[^>]*>?/gm, '').substring(0, 100) + '...' : '')}
                        </p>
                        
                        <div className="flex items-center gap-6 text-xs font-semibold text-muted-foreground">
                          <span className="flex items-center gap-1.5"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg> {article.views || 0}</span>
                          <span className="flex items-center gap-1.5"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg> {article.comments?.length || 0}</span>
                          <span className="flex items-center gap-1.5 text-primary"><svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" /></svg> {article.likes?.length || 0}</span>
                        </div>
                      </div>
                    ))
                  )}

                  {activeTab === 'debates' && (
                    debatePosts.length === 0 ? (
                      <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                        <svg className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                        <p className="text-lg font-bold text-foreground mb-2">尚未參與任何非同步辯論</p>
                        <p className="text-sm text-muted-foreground mb-6">在文章下方的辯論區發表觀點後將會顯示在此處。</p>
                        {isOwnProfile && (
                          <Link href="/forum" className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white dark:text-slate-950 rounded-xl text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
                            前往論壇
                          </Link>
                        )}
                      </div>
                    ) : debatePosts.map((post) => (
                      <Link key={post.id} href={`/forum/${post.article_id}`} className="block">
                        <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-shadow group">
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex items-center gap-2">
                              <span className={`px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full border ${
                                post.stance === 'pro' ? 'bg-primary/10 text-primary border-primary/20' :
                                post.stance === 'con' ? 'bg-error/10 text-error border-error/20' :
                                'bg-gray-100 dark:bg-gray-800 text-muted-foreground border-gray-200 dark:border-gray-700'
                              }`}>
                                {post.stance === 'pro' ? '正方' : post.stance === 'con' ? '反方' : '中立'}
                              </span>
                              <span className="text-xs text-muted-foreground">· {new Date(post.created_at).toLocaleDateString()}</span>
                            </div>
                          </div>
                          <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">{post.title}</h3>
                          <p className="text-sm text-muted-foreground mb-4 line-clamp-2 break-words">
                            {post.content ? post.content.replace(/<[^>]*>?/gm, '').substring(0, 120) + '...' : ''}
                          </p>
                          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="font-medium min-w-0 truncate">來自文章：{post.article_title}</span>
                            <span className="flex items-center gap-1.5 font-semibold text-primary shrink-0">
                              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" /></svg>
                              {Array.isArray(post.liked_by_users) ? post.liked_by_users.length : 0}
                            </span>
                          </div>
                        </div>
                      </Link>
                    ))
                  )}

                  {activeTab === 'liked' && (
                    <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                      <svg className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                      <p className="text-lg font-bold text-foreground mb-2">收藏功能即將推出</p>
                      <p className="text-sm text-muted-foreground">按讚收藏的文章將會在此處集中顯示。</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column - Profile */}
              <div className="lg:col-span-4 min-w-0 flex flex-col gap-6">
                <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-8 rounded-3xl shadow-sm text-center">
                  <div className="w-24 h-24 bg-gradient-to-br from-primary to-secondary text-white rounded-full flex items-center justify-center text-4xl font-black shadow-lg mx-auto mb-5 relative group overflow-hidden">
                    {userData.avatarType === 'google' && userData.avatarUrl ? (
                      <Image src={userData.avatarUrl} alt={userData.name} fill className="object-cover" />
                    ) : userData.avatarType === 'character' || userData.avatarType === 'emoji' ? (
                      <span>{userData.avatarValue}</span>
                    ) : userData.avatarUrl && userData.avatarType === 'default' ? (
                      <Image src={userData.avatarUrl} alt={userData.name} fill className="object-cover" />
                    ) : (
                      <span>{userData.initial}</span>
                    )}
                    {isOwnProfile && (
                      <button 
                        type="button"
                        onClick={() => {
                          setEditAvatarType(userData.avatarType || 'default');
                          setEditAvatarValue(userData.avatarValue || '');
                          setIsEditAvatarModalOpen(true);
                        }}
                        aria-label="編輯頭像"
                        className="absolute inset-0 bg-black/40 md:bg-black/50 text-white flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity z-10"
                      >
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                      </button>
                    )}
                  </div>
                  <h2 className="text-2xl font-black text-foreground mb-2 break-words">{userData.name}</h2>
                  <span className="inline-block px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-xs font-bold rounded-full tracking-wide mb-4">{userData.role}</span>
                  
                  <div className="flex flex-col items-center gap-1 mb-6">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 2a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 2zM5.5 5.5A.75.75 0 016.56 4.44l1.06 1.06a.75.75 0 11-1.06 1.06L5.5 5.5zm8.94 0a.75.75 0 010 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06a.75.75 0 011.06 0zM10 17a.75.75 0 01-.75-.75v-1.5a.75.75 0 011.5 0v1.5A.75.75 0 0110 17zm-4.5-4.5a.75.75 0 011.06 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06zm8.94 0a.75.75 0 011.06-1.06l1.06 1.06a.75.75 0 11-1.06 1.06l-1.06-1.06z" clipRule="evenodd" /></svg>
                      {userData.stats.debateRank} ({userData.stats.debateElo})
                    </div>
                    <div className="text-[11px] text-muted-foreground font-medium flex items-center gap-2 mt-2">
                      <span>{userData.stats.wins}勝 {userData.stats.losses}敗 {userData.stats.draws}和</span>
                      {userData.stats.streak >= 2 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded font-bold">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M12.395 2.553a1 1 0 00-1.45-.385c-.345.23-.614.558-.822.88-.214.33-.403.713-.57 1.116-.334.804-.614 1.768-.84 2.734a31.365 31.365 0 00-.613 3.58 2.64 2.64 0 01-.945-1.067c-.328-.68-.398-1.534-.398-2.654A1 1 0 005.05 6.05 6.981 6.981 0 003 11a7 7 0 1011.95-4.95c-.592-.591-.98-.985-1.348-1.467-.363-.476-.724-1.063-1.207-2.03zM12.12 15.12A3 3 0 017 13s.879.5 2.5.5c0-1 .5-4 1.25-4.5.5 1 .786 1.293 1.371 1.879A2.99 2.99 0 0113 13a2.99 2.99 0 01-.879 2.121z" clipRule="evenodd" /></svg>
                          {userData.stats.streak} 連勝
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-200 dark:border-gray-800 flex flex-col gap-3">
                    {isOwnProfile && (
                      <Link href="/forum/edit" className="w-full bg-primary text-white dark:text-slate-950 rounded-xl py-3 text-sm font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors flex justify-center items-center gap-2">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        撰寫文章
                      </Link>
                    )}
                    <button type="button" onClick={handleShare} className="w-full bg-background dark:bg-[#111111] text-foreground border border-gray-200 dark:border-gray-800 rounded-full py-3 text-sm font-bold hover:bg-muted dark:hover:bg-gray-800 transition-colors flex justify-center items-center gap-2">
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-5.368m0 5.368l5.657 5.657m-5.657-5.657l5.657-5.657m0 11.314a3 3 0 105.368-5.368m-5.368 5.368l-5.657-5.657m5.657-5.657a3 3 0 105.368 5.368" /></svg>
                      分享主頁
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
              <div>
                <h1 className="text-3xl font-black text-foreground tracking-tight flex items-center gap-3">
                  <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                  通知中心
                </h1>
                <p className="text-muted-foreground mt-2 text-sm">您的最新互動通知。</p>
              </div>
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={isMarkingRead}
                className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 text-foreground hover:bg-muted dark:hover:bg-gray-800 transition-colors px-4 py-2 min-h-[44px] rounded-full text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                {isMarkingRead ? '處理中...' : '全部標為已讀'}
              </button>
            </header>

            <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
              {notifications.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                  <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                  <p className="text-sm font-medium">目前沒有新通知</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {notifications.map(notif => (
                    <div key={notif.id} className={`flex items-start gap-4 p-4 rounded-xl border ${notif.read ? 'bg-gray-50/50 dark:bg-gray-900/20 border-transparent' : 'bg-white dark:bg-[#161616] border-gray-200 dark:border-gray-800 shadow-sm'}`}>
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-bold text-foreground mb-1">{notif.title}</h4>
                        {notif.body && <p className="text-xs text-muted-foreground line-clamp-2">{notif.body}</p>}
                        <span className="text-[10px] text-muted-foreground mt-2 block">{new Date(notif.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Avatar Modal */}
      {isEditAvatarModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="edit-avatar-modal-title" className="bg-background dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h3 id="edit-avatar-modal-title" className="text-xl font-black text-foreground mb-4">編輯頭像</h3>
            
            <div className="space-y-4">
              <label className="flex items-center gap-3 p-3 border border-gray-200 dark:border-zinc-800 rounded-xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
                <input type="radio" name="avatarType" value="default" checked={editAvatarType === 'default'} onChange={() => setEditAvatarType('default')} className="text-primary focus:ring-primary" />
                <span className="font-semibold">預設 (名字首字)</span>
              </label>
              
              <label className="flex items-center gap-3 p-3 border border-gray-200 dark:border-zinc-800 rounded-xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
                <input type="radio" name="avatarType" value="character" checked={editAvatarType === 'character' || editAvatarType === 'emoji'} onChange={() => setEditAvatarType('character')} className="text-primary focus:ring-primary" />
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-3">
                  <span className="font-semibold whitespace-nowrap">單一字元 / Emoji</span>
                  {(editAvatarType === 'character' || editAvatarType === 'emoji') && (
                    <input 
                      type="text" 
                      value={editAvatarType === 'character' || editAvatarType === 'emoji' ? editAvatarValue : ''}
                      onChange={(e) => setEditAvatarValue(e.target.value)}
                      placeholder="中 或 😎"
                      className="w-24 px-2 py-1.5 min-h-[44px] text-base sm:text-sm text-center border border-gray-300 dark:border-zinc-700 rounded-md bg-transparent"
                    />
                  )}
                </div>
              </label>
              
              {userData?.hasGoogleAvatar && (
                <label className="flex items-center gap-3 p-3 border border-gray-200 dark:border-zinc-800 rounded-xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
                  <input type="radio" name="avatarType" value="google" checked={editAvatarType === 'google'} onChange={() => setEditAvatarType('google')} className="text-primary focus:ring-primary" />
                  <span className="font-semibold">Google 頭像</span>
                  {userData.avatarUrl && (
                    <div className="ml-auto w-8 h-8 rounded-full overflow-hidden">
                      <Image src={userData.avatarUrl} alt="Google Avatar" width={32} height={32} />
                    </div>
                  )}
                </label>
              )}
            </div>
            
            <div className="mt-6 flex justify-end gap-3">
              <button 
                type="button"
                onClick={() => setIsEditAvatarModalOpen(false)}
                className="px-4 py-2 min-h-[44px] text-sm font-bold text-muted-foreground hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
                disabled={isUpdatingAvatar}
              >
                取消
              </button>
              <button 
                type="button"
                onClick={handleSaveAvatar}
                className="px-4 py-2 min-h-[44px] text-sm font-bold bg-primary text-white dark:text-slate-950 hover:bg-primary/90 rounded-xl transition-colors flex items-center gap-2"
                disabled={isUpdatingAvatar}
              >
                {isUpdatingAvatar ? '儲存中...' : '儲存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
