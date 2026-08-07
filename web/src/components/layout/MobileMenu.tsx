'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import Image from 'next/image'
import { X, MessageSquare, Swords, LayoutDashboard, PenSquare } from 'lucide-react'
import { User as SupabaseUser } from '@supabase/supabase-js'

export function MobileMenu({ user, isOfficial }: { user: SupabaseUser | null, isOfficial?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [shouldRender, setShouldRender] = useState(false)
  const [isAnimating, setIsAnimating] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true)
      document.body.style.overflow = 'hidden'
      const timer = setTimeout(() => setIsAnimating(true), 10)
      return () => clearTimeout(timer)
    } else {
      setIsAnimating(false)
      document.body.style.overflow = ''
      const timer = setTimeout(() => setShouldRender(false), 300)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [])

  const meta = user?.user_metadata || {}
  const displayName = meta.full_name || meta.name || meta.display_name || meta.username || user?.email?.split('@')[0] || 'User'

  const menuContent = shouldRender ? (
    <div className="md:hidden fixed inset-0 z-[999] overflow-hidden">
      {/* 全螢幕深色磨砂背景遮罩 */}
      <div
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          isAnimating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => setIsOpen(false)}
      />
      {/* 滑出側邊欄 (半透明玻璃 + 全螢幕高度) */}
      <aside
        className={`fixed right-0 top-0 bottom-0 h-screen h-[100dvh] w-72 bg-white/80 dark:bg-[#0a0a0a]/80 backdrop-blur-xl border-l border-gray-200/50 dark:border-gray-800/50 shadow-2xl flex flex-col py-6 transition-transform duration-300 ease-out transform ${
          isAnimating ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 mb-8">
          <Link href="/" onClick={() => setIsOpen(false)} className="flex items-center gap-3 group">
            <Image src="/logo.png" alt="Logo" width={36} height={36} className="object-contain" />
            <span className="font-black text-foreground group-hover:text-primary transition-colors">數學無法黨</span>
          </Link>
          <button
            onClick={() => setIsOpen(false)}
            className="p-2 text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 px-3 flex-1">
          <Link
            href="/forum"
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
          >
            <MessageSquare className="w-5 h-5" />
            論壇
          </Link>
          <Link
            href="/debate"
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
          >
            <Swords className="w-5 h-5" />
            辯論
          </Link>
          {user && (
            <Link
              href={`/dashboard/${displayName}`}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
            >
              <LayoutDashboard className="w-5 h-5" />
              個人頁面
            </Link>
          )}
          {isOfficial && (
            <Link
              href="/forum/edit"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
            >
              <PenSquare className="w-5 h-5" />
              發布文章
            </Link>
          )}
        </nav>

        <div className="px-6 pt-4 border-t border-gray-200/50 dark:border-gray-800/50">
          {user ? (
            <Link
              href={`/dashboard/${displayName}`}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-primary/10 transition-colors"
            >
              <div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-sm">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-foreground">{displayName}</span>
                <span className="text-xs text-muted-foreground">{user?.email}</span>
              </div>
            </Link>
          ) : (
            <Link
              href="/login"
              onClick={() => setIsOpen(false)}
              className="block text-center px-4 py-3 bg-primary text-white rounded-full font-bold hover:bg-primary/90 transition-colors"
            >
              登入 / 註冊
            </Link>
          )}
        </div>
      </aside>
    </div>
  ) : null

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="md:hidden p-2 -mr-2 text-foreground hover:text-primary transition-colors"
        aria-label="開啟選單"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {isMounted && menuContent && createPortal(menuContent, document.body)}
    </>
  )
}