'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/utils/supabase/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email) {
      setError('請輸入電子郵件');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('請輸入有效的電子郵件地址');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });

      if (resetError) {
        console.error('resetPasswordForEmail error:', resetError);
        setError('發送重設密碼信件失敗，請稍後再試');
        return;
      }

      setIsSent(true);
    } catch (err: unknown) {
      console.error('forgot-password error:', err);
      setError('發生未知的錯誤');
    } finally {
      setLoading(false);
    }
  };

  if (isSent) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16 w-full">
        <div className="flex w-full max-w-md flex-col justify-center space-y-6 sm:w-[400px] p-6 sm:p-8 bg-white/60 dark:bg-zinc-900/60 backdrop-blur-xl border border-gray-100 dark:border-zinc-800 rounded-[28px] shadow-xl">
          <div className="text-center mb-6">
            <div className="inline-block p-4 bg-white dark:bg-zinc-800 rounded-2xl shadow-sm mb-6">
              <Image src="/logo.png" alt="數學無法黨 Logo" width={64} height={64} className="mx-auto" />
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-blue-600 dark:text-blue-400">信件已寄出</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">請檢查您的電子郵件信箱</p>
          </div>
          
          <div className="text-center space-y-6">
            <div className="p-6 rounded-2xl bg-blue-50/50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/30">
              <svg className="w-10 h-10 mx-auto mb-3 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5M3 10l6.75 4.5M21 10l-6.75 4.5m0 0l-1.14.76a2 2 0 01-2.22 0l-1.14-.76" />
              </svg>
              <p className="text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
                我們已寄出重設密碼連結至 <br/><span className="text-blue-600 dark:text-blue-400 font-bold break-all">{email}</span>。<br/>請在 24 小時內前往收信並點擊連結重設您的密碼。
              </p>
            </div>
            
            <Link
              href="/login"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-white dark:text-slate-950 hover:bg-secondary h-12 px-4 py-2 w-full font-black tracking-widest text-lg"
            >
              返回登入頁面
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16 w-full">
      <div className="flex w-full max-w-md flex-col justify-center space-y-6 sm:w-[400px] p-6 sm:p-8 bg-white/60 dark:bg-zinc-900/60 backdrop-blur-xl border border-gray-100 dark:border-zinc-800 rounded-[28px] shadow-xl">
        <div className="text-center mb-6">
          <div className="inline-block p-4 bg-white dark:bg-zinc-800 rounded-2xl shadow-sm mb-6">
            <Image src="/static/logo_cute.webp" alt="logo" width={64} height={64} className="mx-auto" />
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-blue-600 dark:text-blue-400">重設密碼</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">請輸入您的註冊電子郵件，我們將發送重設密碼連結給您。</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 text-red-500 p-3 rounded-md text-sm border border-red-200 dark:border-red-800/30 text-center">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-xs font-extrabold uppercase tracking-widest text-blue-600/70 dark:text-blue-400/70 ml-1">
              Email / 電子郵件
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex h-12 w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent px-4 py-2 text-base sm:text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="email@example.com"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-white dark:text-slate-950 hover:bg-secondary h-12 px-4 py-2 w-full font-black tracking-widest text-lg"
          >
            {loading ? '傳送中...' : '傳送重設連結'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            記起密碼了？{' '}
            <Link href="/login" className="text-blue-600 dark:text-blue-400 font-black hover:underline ml-1 py-2 inline-block">
              返回登入
            </Link>
          </p>
        </div>
        
        <div className="mt-4 text-center">
          <Link href="/forum" className="text-xs text-gray-400 hover:text-gray-600 dark:text-zinc-500 dark:hover:text-zinc-400 uppercase tracking-widest transition-colors py-2 inline-block">
            Back to forum / 返回論壇首頁
          </Link>
        </div>
      </div>
    </div>
  );
}
