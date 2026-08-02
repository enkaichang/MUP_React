'use client'

import { useState } from 'react'
import { register } from '@/app/actions/auth'
import Link from 'next/link'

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
    } catch (err) {
      setError('發生未知的錯誤')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex w-full max-w-md flex-col justify-center space-y-6 sm:w-[350px] mx-auto mt-20">
      <div className="flex flex-col space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">註冊數學無法黨</h1>
        <p className="text-sm text-gray-500">
          填寫以下資訊來建立您的新帳號
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div className="bg-red-50 text-red-500 p-3 rounded-md text-sm border border-red-200">
            {error}
          </div>
        )}
        
        {success && (
          <div className="bg-green-50 text-green-600 p-3 rounded-md text-sm border border-green-200">
            {success}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="username" className="text-sm font-medium leading-none">使用者名稱 (帳號)</label>
          <input
            id="username"
            name="username"
            type="text"
            required
            className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="請輸入帳號"
          />
        </div>
        
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm font-medium leading-none">電子郵件</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="m@example.com"
          />
        </div>
        
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium leading-none">密碼</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="最少 6 個字元"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-gray-900 text-white hover:bg-gray-900/90 h-10 px-4 py-2 w-full mt-2"
        >
          {loading ? '處理中...' : '註冊'}
        </button>
      </form>

      <p className="px-8 text-center text-sm text-gray-500">
        已經有帳號了嗎？{' '}
        <Link href="/login" className="underline underline-offset-4 hover:text-gray-900">
          登入
        </Link>
      </p>
    </div>
  )
}
