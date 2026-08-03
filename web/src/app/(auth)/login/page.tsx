'use client'

import { useState } from 'react'
import { login, studentInstantLogin } from '@/app/actions/auth'
import { createClient } from '@/utils/supabase/client'
import Link from 'next/link'
import { Lock } from 'lucide-react'

export default function LoginPage() {
  const [isStudent, setIsStudent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleOAuthLogin = async (provider: 'google' | 'github') => {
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
    } catch (err) {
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
      if (isStudent) {
        const res = await studentInstantLogin(formData)
        if (res?.error) setError(res.error)
      } else {
        const res = await login(formData)
        if (res?.error) setError(res.error)
      }
    } catch (err) {
      setError('發生未知的錯誤')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-grow flex items-center justify-center px-6 py-20 w-full">
      <div className="w-full max-w-md">
        {/* Card Container */}
        <div className="bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] p-8 md:p-12 shadow-2xl relative overflow-hidden">
          {/* Decorative Background Element */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-3xl"></div>
          
          <div className="relative">
            <div className="text-center mb-10">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 text-primary mb-6">
                <Lock className="w-8 h-8" />
              </div>
              <h1 className="text-3xl font-bold tracking-tighter font-display mb-2">歡迎回來</h1>
              <p className="text-muted-foreground">
                {isStudent ? '輸入學號與姓名即可快速登入' : '請登入以參與理性辯證'}
              </p>
            </div>

            <div className="flex justify-center space-x-4 mb-6 text-sm">
              <button
                type="button"
                onClick={() => setIsStudent(false)}
                className={`px-4 py-2 rounded-xl transition-all font-bold ${!isStudent ? 'bg-primary text-white border border-primary' : 'bg-transparent text-muted-foreground hover:text-foreground border border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'}`}
              >
                一般登入
              </button>
              <button
                type="button"
                onClick={() => setIsStudent(true)}
                className={`px-4 py-2 rounded-xl transition-all font-bold ${isStudent ? 'bg-primary text-white border border-primary' : 'bg-transparent text-muted-foreground hover:text-foreground border border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'}`}
              >
                學生快速登入
              </button>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="bg-red-500/10 text-red-500 p-3 rounded-xl text-sm border border-red-500/20 font-medium">
                  {error}
                </div>
              )}

              {!isStudent ? (
                <>
                  <div>
                    <label htmlFor="email" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">帳號名稱或電子郵件</label>
                    <input type="text" id="email" name="email" required placeholder="username 或 name@example.com" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2 ml-1">
                      <label htmlFor="password" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground">密碼</label>
                      <Link href="#forgot-password" className="text-xs font-medium text-primary hover:underline">忘記密碼？</Link>
                    </div>
                    <input type="password" id="password" name="password" required placeholder="••••••••" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="studentId" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">學號</label>
                    <input type="text" id="studentId" name="studentId" required placeholder="例如：11155001" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2 ml-1">
                      <label htmlFor="displayName" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground">姓名</label>
                    </div>
                    <input type="text" id="displayName" name="displayName" required placeholder="您的姓名" className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground" />
                  </div>
                </>
              )}

              <button disabled={loading} type="submit" className="w-full py-4 bg-primary text-white rounded-full font-bold hover:bg-secondary transition-all duration-300 shadow-lg mt-2 disabled:opacity-50">
                {loading ? '處理中...' : '立即登入'}
              </button>
            </form>

            {!isStudent && (
              <>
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
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleOAuthLogin('github')}
                    className="w-full flex items-center justify-center gap-3 py-3.5 border border-gray-200 dark:border-gray-700 rounded-full hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors font-medium text-sm text-foreground disabled:opacity-50 cursor-pointer"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" /></svg>
                    使用 GitHub 帳號登入
                  </button>
                </div>

                <p className="text-center mt-10 text-sm text-muted-foreground">
                  尚未成為數友？{' '}
                  <Link href="/register" className="text-primary font-bold hover:underline">註冊新帳號</Link>
                </p>
              </>
            )}
          </div>
        </div>

        {/* Bottom Links */}
        <div className="mt-8 flex justify-center gap-6 text-xs text-muted-foreground font-medium">
          <Link href="/privacy-policy" className="hover:text-foreground">隱私權政策</Link>
          <Link href="/" className="hover:text-foreground">返回首頁</Link>
        </div>
      </div>
    </div>
  )
}
