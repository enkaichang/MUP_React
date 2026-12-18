'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import Link from 'next/link'
import { Lock } from 'lucide-react'

function LoginContent() {
  const searchParams = useSearchParams()
  const [error, setError] = useState<string | null>(() =>
    searchParams.get('error') === 'oauth_failed'
      ? 'Google 登入失敗或已取消，請再試一次'
      : null
  )
  const [loading, setLoading] = useState(false)

  const rawNext = searchParams.get('next')
  const safeNext =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('\\')
      ? rawNext
      : null

  const handleGoogleLogin = async () => {
    setError(null)
    setLoading(true)
    try {
      const supabase = createClient()
      const callbackUrl = safeNext
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
        : `${window.location.origin}/auth/callback`
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl,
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

            {error && (
              <div className="bg-error/10 text-error p-3 rounded-xl text-sm border border-error/20 font-medium mb-6 text-center">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 py-4 px-6 bg-primary text-white dark:text-slate-950 rounded-full font-bold hover:bg-secondary transition-all duration-300 shadow-lg disabled:opacity-50 cursor-pointer"
            >
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white">
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
              </span>
              {loading ? '正在導向 Google...' : '使用 Google 帳號登入'}
            </button>

            <p className="text-center mt-6 text-xs text-muted-foreground">
              首次使用 Google 登入將自動為您建立帳號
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

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  )
}
