'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function StudentLoginPage() {
  const [studentId, setStudentId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !displayName) {
      alert('請填寫學號與姓名');
      return;
    }
    
    setLoading(true);
    // Simulate login
    setTimeout(() => {
      setLoading(false);
      router.push('/forum');
    }, 1500);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-6 bg-gray-50 dark:bg-black font-sans relative">
      <div className="max-w-md w-full bg-white/80 dark:bg-zinc-900/85 backdrop-blur-xl border border-gray-200 dark:border-zinc-800 rounded-3xl p-8 md:p-14 shadow-2xl relative">
        <div className="text-center mb-12">
          <div className="inline-block p-4 bg-gray-50 dark:bg-zinc-800 rounded-2xl shadow-sm mb-6">
            <div className="w-16 h-16 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-2xl">
              數學
            </div>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-blue-600 dark:text-blue-400">大直高中國中部學生入口</h1>
          <p className="text-sm mt-3 text-gray-500 dark:text-gray-400">輸入學號與姓名即可進入，無需密碼與信箱</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-blue-600 dark:text-blue-400 text-xs font-black tracking-widest uppercase mb-2 ml-1">學號 / Student ID</label>
            <input 
              type="text" 
              value={studentId}
              onChange={(e) => setStudentId(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              className="w-full px-4 py-3.5 text-base rounded-xl border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              placeholder="請輸入學號"
              required
            />
          </div>
          <div>
            <label className="block text-blue-600 dark:text-blue-400 text-xs font-black tracking-widest uppercase mb-2 ml-1">姓名 / Name</label>
            <input 
              type="text" 
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-4 py-3.5 text-base rounded-xl border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              placeholder="請輸入您的姓名"
              required
            />
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-4 bg-primary hover:bg-secondary text-white font-black tracking-widest text-lg rounded-full transition-colors shadow-md shadow-primary/20 disabled:opacity-70 flex items-center justify-center gap-2"
          >
            {loading ? (
              <><svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg> 登入中...</>
            ) : (
              <><svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" /></svg> 進入論壇</>
            )}
          </button>
        </form>

        <div className="mt-10 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            不是大直高中國中部學生？ 
            <Link href="/login" className="text-blue-600 dark:text-blue-400 font-black hover:underline ml-1">
              返回一般登入
            </Link>
          </p>
        </div>

        <div className="mt-8 text-center">
          <Link href="/forum" className="text-xs uppercase tracking-widest text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors">
            Back to forum / 返回論壇首頁
          </Link>
        </div>
      </div>
    </div>
  );
}
