'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { LogOut, User, PenSquare } from 'lucide-react'
import { logout } from '@/app/actions/auth'
import { User as SupabaseUser } from '@supabase/supabase-js'

export function UserDropdown({ user, isOfficial }: { user: SupabaseUser, isOfficial?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // 從 Supabase 的 user.user_metadata 或 email 取出名稱
  const meta = user?.user_metadata || {}
  const avatarType = meta.avatar_type || 'default'
  const avatarValue = meta.avatar_value || ''
  const avatarUrl = meta.avatar_url || meta.picture || ''
  const displayName = meta.full_name || meta.name || meta.display_name || meta.username || user?.email?.split('@')[0] || 'User'
  const initial = displayName.charAt(0).toUpperCase()

  return (
    <div className="relative" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 focus:outline-none transition-transform hover:scale-105"
      >
        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary/20 hover:border-primary transition-colors flex items-center justify-center bg-primary/10 text-primary font-bold shadow-sm text-lg">
          {avatarType === 'google' && avatarUrl ? (
            <Image src={avatarUrl} alt={displayName} width={40} height={40} className="object-cover w-full h-full" />
          ) : avatarType === 'character' || avatarType === 'emoji' ? (
            <span>{avatarValue}</span>
          ) : avatarUrl && avatarType === 'default' ? (
            <Image src={avatarUrl} alt={displayName} width={40} height={40} className="object-cover w-full h-full" />
          ) : (
            <span>{initial}</span>
          )}
        </div>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-gray-200 dark:border-zinc-800 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="p-4 border-b border-gray-100 dark:border-zinc-800 bg-gray-50/50 dark:bg-zinc-900/50">
            <p className="text-sm font-bold text-foreground truncate">{displayName}</p>
            <p className="text-xs text-muted-foreground truncate mt-0.5">{user?.email}</p>
          </div>
          <div className="p-2 flex flex-col gap-1">
            {isOfficial && (
              <Link 
                href="/forum/edit" 
                className="flex items-center gap-3 px-3 py-2 text-sm text-foreground hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-colors font-medium"
                onClick={() => setIsOpen(false)}
              >
                <PenSquare className="w-4 h-4 text-primary" />
                發布文章
              </Link>
            )}
            <Link 
              href={`/dashboard/${user?.user_metadata?.username || displayName}`} 
              className="flex items-center gap-3 px-3 py-2 text-sm text-foreground hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-colors font-medium"
              onClick={() => setIsOpen(false)}
            >
              <User className="w-4 h-4 text-primary" />
              個人頁面
            </Link>
          </div>
          <div className="p-2 border-t border-gray-100 dark:border-zinc-800">
            <form action={logout}>
              <button 
                type="submit"
                className="flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-full transition-colors w-full text-left font-bold"
              >
                <LogOut className="w-4 h-4" />
                登出
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
