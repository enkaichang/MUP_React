'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/utils/supabase/client';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasValidSession, setHasValidSession] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    async function checkSession() {
      try {
        const supabase = createClient();
        const { data: { user }, error: sessionError } = await supabase.auth.getUser();
        if (mounted) {
          setHasValidSession(Boolean(user) && !sessionError);
        }
      } catch {
        if (mounted) {
          setHasValidSession(false);
        }
      }
    }
    checkSession();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!password || password.length < 6) {
      setError('密碼長度必須至少為 6 個字元');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        setHasValidSession(false);
        setError('無效或已過期的重設密碼連結，請重新申請');
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        console.error('updateUser password error:', updateError);
        setError('重設密碼失敗，請確認密碼格式並稍後再試');
        return;
      }

      setIsSuccess(true);
    } catch (err: unknown) {
      console.error('reset-password error:', err);
      setError('重設密碼失敗，請稍後再試');
    } finally {
      setLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16 w-full">
        <div className="flex w-full max-w-md flex-col justify-center space-y-6 sm:w-[400px] p-6 sm:p-8 bg-white/60 dark:bg-zinc-900/60 backdrop-blur-xl border border-gray-100 dark:border-zinc-800 rounded-[28px] shadow-xl">
          <div className="text-center mb-6">
            <div className="inline-block p-4 bg-white dark:bg-zinc-800 rounded-2xl shadow-sm mb-6">
              <Image src="/logo.png" alt="數學無法黨 Logo" width={64} height={64} className="mx-auto" />
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-blue-600 dark:text-blue-400">密碼重設成功</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">您的密碼已成功更新！</p>
          </div>
          
          <div className="text-center space-y-6">
            <div className="p-6 rounded-2xl bg-emerald-50/50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/30">
              <svg className="w-10 h-10 mx-auto mb-3 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
                您現在可以使用新密碼重新登入您的帳號。
              </p>
            </div>
            
            <Link
              href="/login"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-white dark:text-slate-950 hover:bg-secondary h-12 px-4 py-2 w-full font-black tracking-widest text-lg"
            >
              前往登入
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
          <h1 className="text-2xl md:text-3xl font-black text-blue-600 dark:text-blue-400">重設您的密碼</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">請輸入您要變更的新密碼。</p>
        </div>

        {hasValidSession === false ? (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl text-center bg-red-50/50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/30">
              <svg className="w-10 h-10 mx-auto mb-3 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
                無效或已過期的重設密碼連結。<br/>請重新申請密碼重設連結。
              </p>
            </div>
            <Link href="/forgot-password" className="inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-white dark:text-slate-950 hover:bg-secondary h-12 px-4 py-2 w-full font-black tracking-widest text-lg">
              重新申請重設連結
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 text-red-500 p-3 rounded-md text-sm border border-red-200 dark:border-red-800/30 text-center">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-password" className="text-xs font-extrabold uppercase tracking-widest text-blue-600/70 dark:text-blue-400/70 ml-1">
                New Password / 新密碼
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="flex h-12 w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent px-4 py-2 pr-12 text-base sm:text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="至少 6 個字元"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? '隱藏密碼' : '顯示密碼'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 p-2"
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.29 3.29m0 0a10.05 10.05 0 015.71-1.583c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0l-3.29-3.29" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || hasValidSession === null}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-white dark:text-slate-950 hover:bg-secondary h-12 px-4 py-2 w-full font-black tracking-widest text-lg"
            >
              {loading ? '處理中...' : '確認修改密碼'}
            </button>
          </form>
        )}

        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            想起來了？{' '}
            <Link href="/login" className="text-blue-600 dark:text-blue-400 font-black hover:underline ml-1 py-2 inline-block">
              返回登入
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
