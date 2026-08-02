'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/utils/supabase/client';
import { getUserArticles } from '@/app/actions/article';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<'authored' | 'liked'>('authored');
  const [view, setView] = useState<'dashboard' | 'notifications'>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [articles, setArticles] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = '/login';
        return;
      }

      const { data: profile } = await supabase.from('users').select('*').eq('user_id', user.id).single();
      const userArticles = await getUserArticles(user.id);
      
      let totalViews = 0;
      let totalLikes = 0;
      userArticles.forEach((a: any) => {
        totalViews += (a.views || 0);
        totalLikes += (a.likes?.length || 0);
      });

      setUserData({
        name: profile?.username || user.email?.split('@')[0] || 'User',
        role: profile?.role || 'MEMBER',
        initial: (profile?.username || user.email || 'U')[0].toUpperCase(),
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
      setIsLoading(false);
    }
    loadData();
  }, []);

  function getRankName(elo: number) {
    if (elo > 1800) return '倚天答辯';
    if (elo > 1600) return '無敵垃圾桶';
    if (elo > 1400) return '主席的暫停';
    if (elo > 1200) return '禿子的月亮';
    return '拍桌有用嗎';
  }

  if (isLoading) return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black font-sans text-gray-500">載入中...</div>;

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-black font-sans">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-64 fixed left-0 top-0 h-screen bg-white dark:bg-zinc-950 border-r border-gray-200 dark:border-zinc-800 flex-col py-6 px-4 z-50">
        <div className="flex items-center gap-3 mb-10 px-2">
          <Image src="/static/logo.png" alt="logo" width={40} height={40} className="rounded-full" />
          <div className="flex flex-col">
            <span className="font-black text-sm text-blue-600 dark:text-blue-400">數學無法黨</span>
            <span className="text-[10px] font-bold text-gray-500">MATHEMATIC UNSTOPPABLE</span>
          </div>
        </div>
        <nav className="flex flex-col gap-2">
          <button
            onClick={() => setView('dashboard')}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold ${view === 'dashboard' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-900'}`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            總覽儀表板
          </button>
          <button
            onClick={() => setView('notifications')}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold relative ${view === 'notifications' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-900'}`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
            通知中心
            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full"></span>
          </button>
        </nav>
      </aside>

      {/* Mobile Header & Hamburger */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-zinc-950 border-b border-gray-200 dark:border-zinc-800 z-40 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <Image src="/static/logo.png" alt="logo" width={32} height={32} />
          <span className="font-black text-blue-600 dark:text-blue-400">數學無法黨</span>
        </div>
        <button onClick={() => setIsMobileSidebarOpen(true)} className="p-2 text-gray-600 dark:text-gray-300">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsMobileSidebarOpen(false)}></div>
          <aside className="relative w-64 h-full bg-white dark:bg-zinc-950 shadow-2xl flex flex-col py-6 px-4">
            <button onClick={() => setIsMobileSidebarOpen(false)} className="absolute top-4 right-4 text-gray-500">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            <div className="flex items-center gap-3 mb-10 px-2 mt-4">
              <Image src="/static/logo.png" alt="logo" width={40} height={40} className="rounded-full" />
              <div className="flex flex-col">
                <span className="font-black text-sm text-blue-600 dark:text-blue-400">數學無法黨</span>
                <span className="text-[10px] font-bold text-gray-500">MATHEMATIC UNSTOPPABLE</span>
              </div>
            </div>
            <nav className="flex flex-col gap-2">
              <button
                onClick={() => { setView('dashboard'); setIsMobileSidebarOpen(false); }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold ${view === 'dashboard' ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-gray-400'}`}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                總覽儀表板
              </button>
              <button
                onClick={() => { setView('notifications'); setIsMobileSidebarOpen(false); }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-sm font-semibold relative ${view === 'notifications' ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-gray-400'}`}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                通知中心
                <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full"></span>
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:ml-64 pt-20 lg:pt-8 px-4 md:px-8 pb-12 max-w-7xl mx-auto w-full">
        {view === 'dashboard' ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
              <div>
                <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight">歡迎回來，{userData.name}</h1>
                <p className="text-gray-500 dark:text-gray-400 mt-2 text-sm">這是您的個人儀表板摘要。</p>
              </div>
              <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 px-4 py-2 rounded-xl shadow-sm">
                <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                <span className="text-sm font-bold text-gray-700 dark:text-gray-300">{userData.role}</span>
              </div>
            </header>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
              <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-1 rounded-md">發布文章</span>
                </div>
                <div className="text-3xl font-black text-gray-900 dark:text-white mb-1">{userData.stats.articles}</div>
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">總計數</div>
              </div>
              <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2 py-1 rounded-md">總觀看</span>
                </div>
                <div className="text-3xl font-black text-gray-900 dark:text-white mb-1">{userData.stats.views.toLocaleString()}</div>
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">總計數</div>
              </div>
              <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 rounded-3xl shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                  </div>
                  <span className="text-xs font-bold bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 px-2 py-1 rounded-md">總獲讚</span>
                </div>
                <div className="text-3xl font-black text-gray-900 dark:text-white mb-1">{userData.stats.likes.toLocaleString()}</div>
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">總計數</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column - Articles */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                <div className="flex items-center bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-1.5 rounded-full w-max shadow-sm">
                  <button
                    onClick={() => setActiveTab('authored')}
                    className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-bold transition-all ${activeTab === 'authored' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}
                  >
                    發布文章
                  </button>
                  <button
                    onClick={() => setActiveTab('liked')}
                    className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-bold transition-all ${activeTab === 'liked' ? 'bg-rose-500 text-white shadow-md' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}
                  >
                    按讚收藏
                  </button>
                </div>

                <div className="space-y-4">
                  {articles.length === 0 ? (
                    <div className="text-center text-gray-500 py-10">目前沒有發表任何文章</div>
                  ) : articles.map((article) => (
                    <div key={article.id} className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-shadow group">
                      <div className="flex justify-between items-start mb-3">
                        <span className="text-xs font-medium text-gray-400">{new Date(article.date).toLocaleDateString()}</span>
                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Link href={`/forum/edit/${article.id}`} className="p-1.5 text-gray-400 hover:text-blue-600 bg-gray-50 hover:bg-blue-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          </Link>
                          <button className="p-1.5 text-gray-400 hover:text-red-600 bg-gray-50 hover:bg-red-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>
                      </div>
                      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 group-hover:text-blue-600 transition-colors">
                        <Link href={`/forum/${article.id}`}>{article.title}</Link>
                      </h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 line-clamp-2">{article.ai_summary || article.content.substring(0, 100) + '...'}</p>
                      
                      <div className="flex items-center gap-6 text-xs font-semibold text-gray-500">
                        <span className="flex items-center gap-1.5"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg> {article.views || 0}</span>
                        <span className="flex items-center gap-1.5"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg> {article.comments?.length || 0}</span>
                        <span className="flex items-center gap-1.5 text-rose-500"><svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" /></svg> {article.likes?.length || 0}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column - Profile */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-8 rounded-3xl shadow-sm text-center">
                  <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-full flex items-center justify-center text-4xl font-black shadow-lg mx-auto mb-5 relative">
                    {userData.initial}
                    <div className="absolute bottom-0 right-0 w-6 h-6 bg-green-500 border-4 border-white dark:border-zinc-900 rounded-full"></div>
                  </div>
                  <h2 className="text-2xl font-black text-gray-900 dark:text-white mb-2">{userData.name}</h2>
                  <span className="inline-block px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-xs font-bold rounded-full tracking-wide mb-4">{userData.role}</span>
                  
                  <div className="flex flex-col items-center gap-1 mb-6">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 2a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 2zM5.5 5.5A.75.75 0 016.56 4.44l1.06 1.06a.75.75 0 11-1.06 1.06L5.5 5.5zm8.94 0a.75.75 0 010 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06a.75.75 0 011.06 0zM10 17a.75.75 0 01-.75-.75v-1.5a.75.75 0 011.5 0v1.5A.75.75 0 0110 17zm-4.5-4.5a.75.75 0 011.06 1.06l-1.06 1.06a.75.75 0 11-1.06-1.06l1.06-1.06zm8.94 0a.75.75 0 011.06-1.06l1.06 1.06a.75.75 0 11-1.06 1.06l-1.06-1.06z" clipRule="evenodd" /></svg>
                      {userData.stats.debateRank} ({userData.stats.debateElo})
                    </div>
                    <div className="text-[11px] text-gray-500 font-medium flex items-center gap-2 mt-2">
                      <span>{userData.stats.wins}勝 {userData.stats.losses}敗 {userData.stats.draws}和</span>
                      {userData.stats.streak >= 2 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-red-100 text-red-600 rounded font-bold">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M12.395 2.553a1 1 0 00-1.45-.385c-.345.23-.614.558-.822.88-.214.33-.403.713-.57 1.116-.334.804-.614 1.768-.84 2.734a31.365 31.365 0 00-.613 3.58 2.64 2.64 0 01-.945-1.067c-.328-.68-.398-1.534-.398-2.654A1 1 0 005.05 6.05 6.981 6.981 0 003 11a7 7 0 1011.95-4.95c-.592-.591-.98-.985-1.348-1.467-.363-.476-.724-1.063-1.207-2.03zM12.12 15.12A3 3 0 017 13s.879.5 2.5.5c0-1 .5-4 1.25-4.5.5 1 .786 1.293 1.371 1.879A2.99 2.99 0 0113 13a2.99 2.99 0 01-.879 2.121z" clipRule="evenodd" /></svg>
                          {userData.stats.streak} 連勝
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-100 dark:border-zinc-800 flex flex-col gap-3">
                    <Link href="/forum/create" className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-bold shadow-md shadow-blue-500/20 hover:bg-blue-700 transition-colors flex justify-center items-center gap-2">
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      撰寫文章
                    </Link>
                    <button className="w-full bg-white dark:bg-zinc-900 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-zinc-700 rounded-xl py-3 text-sm font-bold hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors flex justify-center items-center gap-2">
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
                <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-3">
                  <svg className="w-8 h-8 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                  通知中心
                </h1>
                <p className="text-gray-500 dark:text-gray-400 mt-2 text-sm">您的最新互動通知。</p>
              </div>
              <button className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 shadow-sm">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                全部標為已讀
              </button>
            </header>

            <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 rounded-3xl shadow-sm">
              <div className="text-center py-16 text-gray-400">
                <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                <p className="text-sm font-medium">目前沒有新通知</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
