'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  adminTogglePinArticle,
  getAdminOverviewData,
  type AdminArticleItem,
  type AdminOverviewStats,
  type AdminUserItem,
} from '@/app/actions/user';

const DEFAULT_STATS: AdminOverviewStats = {
  totalArticles: 0,
  totalViews: 0,
  totalUsers: 0,
  pinnedCount: 0,
  pinnedLimit: 3,
};

function formatAdminDate(raw: string): string {
  if (!raw) return '未知日期';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('zh-TW');
}

export default function AdminDashboardPage() {
  const [currentView, setCurrentView] = useState<'articles' | 'users'>('articles');
  const [searchQuery, setSearchQuery] = useState('');
  const [articles, setArticles] = useState<AdminArticleItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [baseStats, setBaseStats] = useState<AdminOverviewStats>(DEFAULT_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null);

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError(null);
    setRefreshNonce((n) => n + 1);
  };

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const res = await getAdminOverviewData();
        if (cancelled) return;
        if (res.error) {
          setLoadError(res.error);
          return;
        }
        setArticles(res.articles || []);
        setUsers(res.users || []);
        setBaseStats(res.stats || DEFAULT_STATS);
      } catch (err) {
        console.error('Error loading admin overview:', err);
        if (!cancelled) {
          setLoadError('載入後台資料失敗，請稍後再試');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [refreshNonce]);

  const pinnedCount = articles.filter((a) => a.pinned).length;
  const stats: AdminOverviewStats = {
    ...baseStats,
    totalArticles: articles.length,
    totalViews: articles.reduce((sum, a) => sum + (a.views || 0), 0),
    totalUsers: users.length,
    pinnedCount,
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredArticles = articles.filter((a) => {
    if (!normalizedQuery) return true;
    return (
      a.title.toLowerCase().includes(normalizedQuery) ||
      a.author.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredUsers = users.filter((u) => {
    if (!normalizedQuery) return true;
    return (
      u.username.toLowerCase().includes(normalizedQuery) ||
      (u.display_name || '').toLowerCase().includes(normalizedQuery) ||
      (u.email || '').toLowerCase().includes(normalizedQuery)
    );
  });

  const togglePin = async (id: string) => {
    if (togglingPinId) return;
    const target = articles.find((a) => a.id === id);
    if (!target) return;
    if (!target.pinned && pinnedCount >= stats.pinnedLimit) {
      alert(`已達到置頂上限（最多 ${stats.pinnedLimit} 篇）`);
      return;
    }

    setTogglingPinId(id);
    try {
      const res = await adminTogglePinArticle(id);
      if (res.error) {
        alert(res.error);
        return;
      }
      const nextPinned = typeof res.pinned === 'boolean' ? res.pinned : !target.pinned;
      setArticles((prev) =>
        prev.map((a) => (a.id === id ? { ...a, pinned: nextPinned } : a))
      );
    } catch (err) {
      console.error('Error toggling pin:', err);
      alert('更新置頂狀態失敗，請稍後再試');
    } finally {
      setTogglingPinId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black pt-8 md:pt-12 pb-20 px-4 md:px-6">
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="h-24 rounded-3xl bg-gray-200 dark:bg-zinc-900" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-40 rounded-3xl bg-gray-200 dark:bg-zinc-900" />
            <div className="h-40 rounded-3xl bg-gray-200 dark:bg-zinc-900" />
            <div className="h-40 rounded-3xl bg-gray-200 dark:bg-zinc-900" />
          </div>
          <div className="h-72 rounded-3xl bg-gray-200 dark:bg-zinc-900" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <p className="text-base font-bold text-foreground">{loadError}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2.5 min-h-[44px] rounded-full bg-primary text-white dark:text-slate-950 text-sm font-bold hover:bg-primary/90 transition-colors"
          >
            重新載入
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black text-gray-900 dark:text-white pt-8 md:pt-12 pb-20 px-4 md:px-6">
      <div className="max-w-6xl mx-auto">
        <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 text-xs font-bold rounded-full bg-primary/10 text-primary uppercase tracking-wider flex items-center gap-1 border border-primary/20">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                系統管理員專區
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">管理儀表板</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">管理網站文章置頂狀態以及查看註冊用戶資料。</p>
          </div>
          <div className="relative w-full md:w-auto md:min-w-[260px]">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input 
              type="text" 
              aria-label="搜尋標題、作者或 Email"
              placeholder="搜尋標題、作者或 Email..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 min-h-[44px] text-base sm:text-sm border border-gray-200 dark:border-zinc-800 rounded-full bg-white dark:bg-zinc-900 text-gray-900 dark:text-white outline-none focus:border-primary transition-colors shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清除搜尋"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            )}
          </div>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <button
            type="button"
            onClick={() => setCurrentView('articles')}
            aria-pressed={currentView === 'articles'}
            className={`w-full text-left p-6 rounded-3xl cursor-pointer transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${currentView === 'articles' ? 'bg-primary/5 border-primary shadow-md shadow-primary/10' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-lg'}`}
          >
            <span className="flex justify-between items-start mb-4">
              <span className="p-3 bg-primary/10 rounded-2xl text-primary flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              </span>
            </span>
            <span className="block text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">文章總數</span>
            <span className="block text-4xl font-black">{stats.totalArticles}</span>
            <span className="text-xs text-primary mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
              點擊管理文章
            </span>
          </button>

          <div className="p-6 rounded-3xl bg-gray-100/70 dark:bg-zinc-900/50 border border-dashed border-gray-300 dark:border-zinc-800 cursor-default">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-success/10 rounded-2xl text-success flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              </div>
            </div>
            <h3 className="text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">總瀏覽量</h3>
            <div className="text-4xl font-black">{stats.totalViews.toLocaleString()}</div>
            <p className="text-xs text-success mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
              全站數據統計
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCurrentView('users')}
            aria-pressed={currentView === 'users'}
            className={`w-full text-left p-6 rounded-3xl cursor-pointer transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${currentView === 'users' ? 'bg-primary/5 border-primary shadow-md shadow-primary/10' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-lg'}`}
          >
            <span className="flex justify-between items-start mb-4">
              <span className="p-3 bg-primary/10 rounded-2xl text-primary flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              </span>
            </span>
            <span className="block text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">註冊用戶</span>
            <span className="block text-4xl font-black">{stats.totalUsers}</span>
            <span className="text-xs text-primary mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
              點擊查看列表
            </span>
          </button>
        </div>

        {/* Views */}
        {currentView === 'articles' && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 px-2">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black">文章管理</h2>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-500 border border-gray-200 dark:border-zinc-700">{filteredArticles.length} 篇</span>
              </div>
              <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 px-4 py-2 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm">
                <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-400">置頂額度：</span>
                <span className="text-base font-black text-primary">{pinnedCount} / {stats.pinnedLimit}</span>
              </div>
            </div>
            
            <div className="space-y-4">
              {filteredArticles.length === 0 ? (
                <div className="bg-white dark:bg-zinc-900 rounded-3xl p-12 text-center border border-gray-200 dark:border-zinc-800 shadow-sm">
                  <p className="text-gray-500">找不到文章</p>
                </div>
              ) : (
                filteredArticles.map(article => (
                  <div key={article.id} className="bg-white dark:bg-zinc-900 rounded-3xl p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-gray-200 dark:border-zinc-800 shadow-sm">
                    <div className="flex items-center gap-4 flex-grow min-w-0">
                      <div className="w-16 h-16 rounded-xl bg-gray-100 dark:bg-zinc-800 flex items-center justify-center flex-shrink-0 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-zinc-700 relative">
                        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        {article.pinned && (
                          <div className="absolute -top-2 -right-2 bg-primary text-white dark:text-slate-950 rounded-full p-1 border-2 border-white dark:border-zinc-900">
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {article.pinned ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-primary/10 text-primary border border-primary/20">已釘選</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400 border border-gray-200 dark:border-zinc-700">普通</span>
                          )}
                          {article.disabled ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-error/10 text-error border border-error/20">已隱藏</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-success/10 text-success border border-success/20">公開</span>
                          )}
                          <span className="text-[10px] text-gray-600 dark:text-gray-400 font-mono">#{article.id}</span>
                        </div>
                        <h4 className="text-lg font-bold truncate mb-1">
                          <Link href={`/forum/${article.id}`} className="hover:text-primary transition-colors">
                            {article.title}
                          </Link>
                        </h4>
                        <div className="text-xs text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="flex items-center gap-1 min-w-0 max-w-full"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg><span className="truncate">{article.author}</span></span>
                          <span className="flex items-center gap-1 shrink-0"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>{formatAdminDate(article.date)}</span>
                          <span className="flex items-center gap-1 shrink-0"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>{article.views}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6 pt-3 md:pt-0 border-t md:border-t-0 border-gray-100 dark:border-zinc-800">
                      <label className={`flex flex-col items-center group ${togglingPinId === article.id ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                        <span className="text-[10px] font-bold text-gray-600 dark:text-gray-400 mb-2 uppercase tracking-wider">釘選</span>
                        <div className={`w-11 h-6 rounded-full transition-colors relative focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 dark:focus-within:ring-offset-zinc-900 ${article.pinned ? 'bg-primary' : 'bg-gray-200 dark:bg-zinc-700'}`}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            aria-label={`釘選文章「${article.title}」`}
                            checked={article.pinned}
                            disabled={togglingPinId === article.id}
                            onChange={() => void togglePin(article.id)}
                          />
                          <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform ${article.pinned ? 'translate-x-5' : 'translate-x-0.5'}`}></div>
                        </div>
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Users */}
        {currentView === 'users' && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 px-2">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black">註冊用戶列表</h2>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-500 border border-gray-200 dark:border-zinc-700">{filteredUsers.length} 位</span>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredUsers.length === 0 ? (
                <div className="col-span-full bg-white dark:bg-zinc-900 rounded-3xl p-12 text-center border border-gray-200 dark:border-zinc-800 shadow-sm">
                  <p className="text-gray-500">找不到用戶</p>
                </div>
              ) : (
                filteredUsers.map(user => {
                  const primaryName = user.display_name || user.username || '未命名用戶';
                  const initial = (Array.from(primaryName)[0] || 'U').toUpperCase();
                  const isAdminUser = user.is_official || user.role === 'admin';
                  return (
                  <div key={user.user_id} className="bg-white dark:bg-zinc-900 rounded-3xl p-5 flex items-start justify-between gap-4 border border-gray-200 dark:border-zinc-800 shadow-sm hover:border-primary transition-colors">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-black text-lg flex-shrink-0 shadow-md">
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate text-base mb-0.5">
                          {primaryName}
                          {user.display_name && user.username && (
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">@{user.username}</span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 font-mono flex items-center gap-1.5 truncate mb-1">
                          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                          <span className="truncate">{user.email || '無 Email'}</span>
                        </div>
                        <div className="text-[10px] text-gray-600 dark:text-gray-400 font-mono truncate break-all">UID: {user.user_id}</div>
                      </div>
                    </div>
                    {isAdminUser ? (
                      <span className="px-2.5 py-1 text-[10px] font-black rounded-full bg-primary/10 text-primary border border-primary/20 whitespace-nowrap shrink-0 flex items-center gap-1">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                        管理員
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 text-[10px] font-black rounded-full bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400 border border-gray-200 dark:border-zinc-700 whitespace-nowrap shrink-0">一般</span>
                    )}
                  </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
