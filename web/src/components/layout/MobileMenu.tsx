'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import Image from 'next/image'
import { X, MessageSquare, Swords, LayoutDashboard, PenSquare, LogOut } from 'lucide-react'
import { logout } from '@/app/actions/auth'
import type { NavbarUser } from './UserDropdown'

const emptySubscribe = () => () => {}

export function MobileMenu({ user }: { user: NavbarUser | null }) {
  const [isOpen, setIsOpen] = useState(false)
  const [shouldRender, setShouldRender] = useState(false)
  const [isAnimating, setIsAnimating] = useState(false)
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  const openMenu = () => {
    setShouldRender(true)
    setIsOpen(true)
  }

  const closeMenu = () => {
    setIsAnimating(false)
    setIsOpen(false)
  }

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      const timer = setTimeout(() => setIsAnimating(true), 10)
      return () => {
        clearTimeout(timer)
        document.body.style.overflow = ''
      }
    }
    const timer = setTimeout(() => setShouldRender(false), 300)
    return () => clearTimeout(timer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [isOpen])

  const displayName = user?.displayName || 'User'
  const initial = displayName.charAt(0).toUpperCase()
  const avatarType = user?.avatarType || 'default'
  const avatarValue = user?.avatarValue || ''
  const avatarUrl = user?.avatarUrl || ''
  const isOfficial = Boolean(user?.isOfficial)

  const menuContent = shouldRender ? (
    <div className="md:hidden fixed inset-0 z-[999] overflow-hidden">
      {/* 全螢幕深色磨砂背景遮罩 */}
      <div
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          isAnimating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={closeMenu}
      />
      {/* 滑出側邊欄 (半透明玻璃 + 全螢幕高度) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="行動版導覽選單"
        className={`fixed right-0 top-0 bottom-0 h-screen h-[100dvh] w-72 bg-white/80 dark:bg-[#0a0a0a]/80 backdrop-blur-xl border-l border-gray-200/50 dark:border-gray-800/50 shadow-2xl flex flex-col pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-out transform ${
          isAnimating ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 mb-6 shrink-0">
          <Link href="/" onClick={closeMenu} className="flex items-center gap-3 group">
            <Image src="/logo.png" alt="Logo" width={36} height={36} className="object-contain" />
            <span className="font-black text-foreground group-hover:text-primary transition-colors">數學無法黨</span>
          </Link>
          <button
            onClick={closeMenu}
            aria-label="關閉選單"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 -mr-2 text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 px-3 flex-1 overflow-y-auto">
          <Link
            href="/forum"
            onClick={closeMenu}
            className="flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
          >
            <MessageSquare className="w-5 h-5 shrink-0" />
            論壇
          </Link>
          <Link
            href="/debate"
            onClick={closeMenu}
            className="flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
          >
            <Swords className="w-5 h-5 shrink-0" />
            辯論
          </Link>
          {user && (
            <Link
              href="/dashboard"
              onClick={closeMenu}
              className="flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
            >
              <LayoutDashboard className="w-5 h-5 shrink-0" />
              個人頁面
            </Link>
          )}
          {isOfficial && (
            <Link
              href="/forum/edit"
              onClick={closeMenu}
              className="flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-foreground hover:bg-primary/10 hover:text-primary transition-colors font-bold"
            >
              <PenSquare className="w-5 h-5 shrink-0" />
              發布文章
            </Link>
          )}
        </nav>

        <div className="px-6 pt-4 border-t border-gray-200/50 dark:border-gray-800/50 shrink-0 space-y-2">
          {user ? (
            <>
              <Link
                href="/dashboard"
                onClick={closeMenu}
                className="flex items-center gap-3 px-3 py-2 min-h-[44px] rounded-xl hover:bg-primary/10 transition-colors"
              >
                <div className="w-9 h-9 flex-shrink-0 rounded-full overflow-hidden bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-sm">
                  {avatarType === 'google' && avatarUrl ? (
                    <Image src={avatarUrl} alt={displayName} width={36} height={36} className="object-cover w-full h-full" />
                  ) : avatarType === 'character' || avatarType === 'emoji' ? (
                    <span>{avatarValue || initial}</span>
                  ) : avatarUrl && avatarType === 'default' ? (
                    <Image src={avatarUrl} alt={displayName} width={36} height={36} className="object-cover w-full h-full" />
                  ) : (
                    <span>{initial}</span>
                  )}
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-sm font-bold text-foreground truncate">{displayName}</span>
                  <span className="text-xs text-muted-foreground truncate">{user?.email}</span>
                </div>
              </Link>
              <form action={logout}>
                <button
                  type="submit"
                  onClick={closeMenu}
                  className="flex items-center gap-3 px-3 py-2.5 min-h-[44px] text-sm text-error hover:bg-error/10 rounded-xl transition-colors w-full text-left font-bold"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  登出
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              onClick={closeMenu}
              className="flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 bg-primary text-white dark:text-slate-950 rounded-full font-bold hover:bg-primary/90 transition-colors text-sm"
            >
              登入
            </Link>
          )}
        </div>
      </aside>
    </div>
  ) : null

  return (
    <>
      <button
        onClick={openMenu}
        className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 -mr-2 text-foreground hover:text-primary transition-colors"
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