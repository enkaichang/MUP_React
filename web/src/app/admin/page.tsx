'use client';

import { useState } from 'react';

type Article = {
  id: string;
  title: string;
  author: string;
  date: string;
  views: number;
  pinned: boolean;
  disabled: boolean;
  img?: string;
};

type User = {
  user_id: string;
  username: string;
  email: string;
  is_official: boolean;
};

export default function AdminDashboardPage() {
  const [currentView, setCurrentView] = useState<'articles' | 'users'>('articles');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Mock Stats
  const stats = {
    totalArticles: 125,
    totalViews: 45678,
    totalUsers: 89,
    pinnedCount: 2,
    pinnedLimit: 3
  };

  // Mock Data
  const [articles, setArticles] = useState<Article[]>([
    { id: '1', title: '數學的美妙之處', author: '站長', date: '2026-08-01', views: 1200, pinned: true, disabled: false },
    { id: '2', title: '微積分入門教學', author: 'Teacher', date: '2026-07-28', views: 850, pinned: false, disabled: false },
    { id: '3', title: '違規文章', author: 'Unknown', date: '2026-07-15', views: 50, pinned: false, disabled: true },
  ]);

  const [users] = useState<User[]>([
    { user_id: 'u1', username: '站長', email: 'admin@math.org', is_official: true },
    { user_id: 'u2', username: 'Teacher', email: 'teacher@math.org', is_official: false },
    { user_id: 'u3', username: 'Student A', email: 'student@math.org', is_official: false },
  ]);

  const filteredArticles = articles.filter(a => 
    a.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    a.author.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = users.filter(u => 
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) || 
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const togglePin = (id: string) => {
    setArticles(prev => prev.map(a => {
      if (a.id === id) {
        if (!a.pinned && stats.pinnedCount >= stats.pinnedLimit) {
          alert('已達到置頂上限');
          return a;
        }
        return { ...a, pinned: !a.pinned };
      }
      return a;
    }));
  };

  const toggleDisable = (id: string) => {
    setArticles(prev => prev.map(a => a.id === id ? { ...a, disabled: !a.disabled } : a));
  };

  return (
    <div className="min-h-[calc(100dvh-73px)] bg-gray-50 dark:bg-black text-gray-900 dark:text-white pt-8 md:pt-12 pb-20 px-4 md:px-6">
      <div className="max-w-6xl mx-auto">
        <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1 border border-blue-200 dark:border-blue-800/30">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                系統管理員專區
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">管理儀表板</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">管理網站文章置頂、隱藏狀態以及查看註冊用戶資料。</p>
          </div>
          <div className="relative w-full md:w-auto md:min-w-[260px]">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input 
              type="text" 
              aria-label="搜尋標題、作者或 Email"
              placeholder="搜尋標題、作者或 Email..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 min-h-[44px] text-base sm:text-sm border border-gray-200 dark:border-zinc-800 rounded-full bg-white dark:bg-zinc-900 text-gray-900 dark:text-white outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清除搜尋"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
            className={`w-full text-left p-6 rounded-3xl cursor-pointer transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${currentView === 'articles' ? 'bg-blue-50 dark:bg-blue-900/10 border-blue-500 shadow-md shadow-blue-500/10' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-lg'}`}
          >
            <span className="flex justify-between items-start mb-4">
              <span className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-2xl text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              </span>
            </span>
            <span className="block text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">文章總數</span>
            <span className="block text-4xl font-black">{stats.totalArticles}</span>
            <span className="text-xs text-blue-600 dark:text-blue-400 mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
              點擊管理文章
            </span>
          </button>

          <div className="p-6 rounded-3xl bg-gray-100/70 dark:bg-zinc-900/50 border border-dashed border-gray-300 dark:border-zinc-800 cursor-default">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-2xl text-green-600 dark:text-green-400 flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              </div>
            </div>
            <h3 className="text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">總瀏覽量</h3>
            <div className="text-4xl font-black">{stats.totalViews.toLocaleString()}</div>
            <p className="text-xs text-green-600 dark:text-green-400 mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
              全站數據統計
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCurrentView('users')}
            aria-pressed={currentView === 'users'}
            className={`w-full text-left p-6 rounded-3xl cursor-pointer transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${currentView === 'users' ? 'bg-amber-50 dark:bg-amber-900/10 border-amber-500 shadow-md shadow-amber-500/10' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-lg'}`}
          >
            <span className="flex justify-between items-start mb-4">
              <span className="p-3 bg-amber-100 dark:bg-amber-900/30 rounded-2xl text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              </span>
            </span>
            <span className="block text-gray-500 dark:text-gray-400 font-bold text-sm mb-1">註冊用戶</span>
            <span className="block text-4xl font-black">{stats.totalUsers}</span>
            <span className="text-xs text-amber-600 dark:text-amber-400 mt-2 font-bold uppercase tracking-wider flex items-center gap-1">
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
                <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-400">置頂額度：</span>
                <span className="text-base font-black text-blue-600">{stats.pinnedCount} / {stats.pinnedLimit}</span>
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
                          <div className="absolute -top-2 -right-2 bg-blue-600 text-white rounded-full p-1 border-2 border-white dark:border-zinc-900">
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {article.pinned ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800/30">已釘選</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400 border border-gray-200 dark:border-zinc-700">普通</span>
                          )}
                          {article.disabled ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800/30">已隱藏</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-800/30">公開</span>
                          )}
                          <span className="text-[10px] text-gray-600 dark:text-gray-400 font-mono">#{article.id}</span>
                        </div>
                        <h4 className="text-lg font-bold truncate mb-1">{article.title}</h4>
                        <div className="text-xs text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="flex items-center gap-1 min-w-0 max-w-full"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg><span className="truncate">{article.author}</span></span>
                          <span className="flex items-center gap-1 shrink-0"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>{article.date}</span>
                          <span className="flex items-center gap-1 shrink-0"><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>{article.views}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6 pt-3 md:pt-0 border-t md:border-t-0 border-gray-100 dark:border-zinc-800">
                      <label className="flex flex-col items-center cursor-pointer group">
                        <span className="text-[10px] font-bold text-gray-600 dark:text-gray-400 mb-2 uppercase tracking-wider">釘選</span>
                        <div className={`w-11 h-6 rounded-full transition-colors relative focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2 dark:focus-within:ring-offset-zinc-900 ${article.pinned ? 'bg-blue-600' : 'bg-gray-200 dark:bg-zinc-700'}`}>
                          <input type="checkbox" className="sr-only" aria-label={`釘選文章「${article.title}」`} checked={article.pinned} onChange={() => togglePin(article.id)} />
                          <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform ${article.pinned ? 'translate-x-5' : 'translate-x-0.5'}`}></div>
                        </div>
                      </label>
                      <label className="flex flex-col items-center cursor-pointer group">
                        <span className="text-[10px] font-bold text-gray-600 dark:text-gray-400 mb-2 uppercase tracking-wider">隱藏</span>
                        <div className={`w-11 h-6 rounded-full transition-colors relative focus-within:ring-2 focus-within:ring-red-500 focus-within:ring-offset-2 dark:focus-within:ring-offset-zinc-900 ${article.disabled ? 'bg-red-600' : 'bg-gray-200 dark:bg-zinc-700'}`}>
                          <input type="checkbox" className="sr-only" aria-label={`隱藏文章「${article.title}」`} checked={article.disabled} onChange={() => toggleDisable(article.id)} />
                          <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform ${article.disabled ? 'translate-x-5' : 'translate-x-0.5'}`}></div>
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
                filteredUsers.map(user => (
                  <div key={user.user_id} className="bg-white dark:bg-zinc-900 rounded-3xl p-5 flex items-start justify-between gap-4 border border-gray-200 dark:border-zinc-800 shadow-sm hover:border-blue-500 transition-colors">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-black text-lg flex-shrink-0 shadow-md">
                        {user.username.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate text-base mb-0.5">{user.username}</div>
                        <div className="text-xs text-gray-500 font-mono flex items-center gap-1.5 truncate mb-1">
                          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                          <span className="truncate">{user.email}</span>
                        </div>
                        <div className="text-[10px] text-gray-600 dark:text-gray-400 font-mono truncate break-all">UID: {user.user_id}</div>
                      </div>
                    </div>
                    {user.is_official ? (
                      <span className="px-2.5 py-1 text-[10px] font-black rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800/30 whitespace-nowrap shrink-0 flex items-center gap-1">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                        管理員
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 text-[10px] font-black rounded-full bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400 border border-gray-200 dark:border-zinc-700 whitespace-nowrap shrink-0">一般</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
