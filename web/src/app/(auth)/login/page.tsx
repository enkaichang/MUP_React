'use client'

import { useState } from 'react'
import { login } from '@/app/actions/auth'
import { createClient } from '@/utils/supabase/client'
import Link from 'next/link'
import { Lock } from 'lucide-react'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleOAuthLogin = async (provider: 'google') => {
    setError(null)
    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      })
      if (error) {
        setError(error.message)
        setLoading(false)
      }
    } catch {
      setError('第三方登入發生錯誤')
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const formData = new FormData(e.currentTarget)
    
    try {
      const res = await login(formData)
      if (res?.error) setError(res.error)
    } catch {
      setError('發生未知的錯誤')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-grow flex items-center justify-center px-4 sm:px-6 py-10 sm:py-20 w-full">
      <div className="w-full max-w-md">
        {/* Card Container */}
        <div className="bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] p-6 sm:p-8 md:p-12 shadow-2xl relative overflow-hidden">
          {/* Decorative Background Element */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-3xl"></div>
          
          <div className="relative">
            <div className="text-center mb-10">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 text-primary mb-6">
                <Lock className="w-8 h-8" />
              </div>
              <h1 className="text-3xl font-bold tracking-tighter font-display mb-2">歡迎回來</h1>
              <p className="text-muted-foreground">
                請登入以參與理性辯證
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="bg-red-500/10 text-red-500 p-3 rounded-xl text-sm border border-red-500/20 font-medium">
                  {error}
                </div>
              )}

                  <div>
                    <label htmlFor="email" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">帳號名稱或電子郵件</label>
                    <input type="text" id="email" name="email" required placeholder="username 或 name@example.com" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-base sm:text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2 ml-1">
                      <label htmlFor="password" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground">密碼</label>
                      <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline py-2 inline-block">忘記密碼？</Link>
                    </div>
                    <input type="password" id="password" name="password" required placeholder="••••••••" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-base sm:text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>

              <button disabled={loading} type="submit" className="w-full py-4 bg-primary text-white dark:text-slate-950 rounded-full font-bold hover:bg-secondary transition-all duration-300 shadow-lg mt-2 disabled:opacity-50">
                {loading ? '處理中...' : '立即登入'}
              </button>
            </form>

                {/* Divider */}
                <div className="relative my-8">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-200 dark:border-gray-700"></div>
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-4 bg-white dark:bg-[#111111] text-muted-foreground uppercase font-bold tracking-widest">或</span>
                  </div>
                </div>

                {/* SSO Options */}
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleOAuthLogin('google')}
                    className="w-full flex items-center justify-center gap-3 py-3.5 border border-gray-200 dark:border-gray-700 rounded-full hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors font-medium text-sm text-foreground disabled:opacity-50 cursor-pointer"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
                    使用 Google 帳號登入
                  </button>

                </div>

                <p className="text-center mt-8 text-sm text-muted-foreground">
                  尚未成為數友？{' '}
                  <Link href="/register" className="text-primary font-bold hover:underline py-2 inline-block">註冊新帳號</Link>
                </p>
          </div>
        </div>

        {/* Bottom Links */}
        <div className="mt-6 flex justify-center gap-6 text-xs text-muted-foreground font-medium">
          <Link href="/privacy-policy" className="hover:text-foreground py-2 inline-block">隱私權政策</Link>
          <Link href="/" className="hover:text-foreground py-2 inline-block">返回首頁</Link>
        </div>
      </div>
    </div>
  )
}
