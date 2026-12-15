'use client'

import { useState } from 'react'
import { register } from '@/app/actions/auth'
import Link from 'next/link'
import { UserPlus } from 'lucide-react'

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    const formData = new FormData(e.currentTarget)
    
    try {
      const res = await register(formData)
      if (res?.error) {
        setError(res.error)
      } else if (res?.success) {
        setSuccess(res.message || '註冊成功！')
      }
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
                <UserPlus className="w-8 h-8" />
              </div>
              <h1 className="text-3xl font-bold tracking-tighter font-display mb-2">成為數友</h1>
              <p className="text-muted-foreground">填寫以下資訊來建立您的新帳號</p>
            </div>

            {/* Register Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="bg-red-500/10 text-red-500 p-3 rounded-xl text-sm border border-red-500/20 font-medium">
                  {error}
                </div>
              )}

              {success && (
                <div className="bg-green-500/10 text-green-500 p-3 rounded-xl text-sm border border-green-500/20 font-medium">
                  {success}
                </div>
              )}

              <div>
                <label htmlFor="username" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">使用者名稱 (帳號)</label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  placeholder="請輸入帳號"
                  className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-base sm:text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">電子郵件</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-base sm:text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 ml-1">密碼</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  placeholder="最少 6 個字元"
                  className="w-full bg-gray-50 dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 rounded-full py-3.5 px-4 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-base sm:text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-600 text-foreground"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-primary text-white dark:text-slate-950 rounded-full font-bold hover:bg-secondary transition-all duration-300 shadow-lg mt-2 disabled:opacity-50"
              >
                {loading ? '處理中...' : '立即註冊'}
              </button>
            </form>

            <p className="text-center mt-8 text-sm text-muted-foreground">
              已經有帳號了嗎？{' '}
              <Link href="/login" className="text-primary font-bold hover:underline py-2 inline-block">登入</Link>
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
