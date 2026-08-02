import Link from 'next/link'
import Image from 'next/image'
import { NotificationDropdown } from '@/components/NotificationDropdown'
import { createClient } from '@/utils/supabase/server'
import { logout } from '@/app/actions/auth'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <nav className="sticky top-0 z-[100] w-full px-6 py-4 flex items-center justify-between text-sm font-medium tracking-tight bg-background/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-10">
        <Link href="/" className="flex items-center gap-3 group">
          <Image src="/logo.png" alt="數學無法黨 Logo" width={40} height={40} className="object-contain transition-transform group-hover:scale-105" />
          <div className="hidden sm:flex flex-col">
            <span className="font-bold text-lg text-foreground group-hover:text-primary transition-colors leading-tight font-display">
              數學無法黨
            </span>
            <span className="text-[8px] text-muted-foreground tracking-[0.15em] font-medium mt-[1px] uppercase">
              Mathematic Unstoppable Party
            </span>
          </div>
        </Link>
        
        <div className="hidden md:flex items-center gap-8 text-muted-foreground">
          <Link href="/forum" className="hover:text-foreground transition-colors">論壇</Link>
          <Link href="/debate" className="hover:text-foreground transition-colors">辯論</Link>
        </div>
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        <NotificationDropdown />
        {user ? (
          <form action={logout}>
            <button type="submit" className="px-4 py-2 sm:px-5 sm:py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all duration-300 font-bold">
              登出
            </button>
          </form>
        ) : (
          <Link href="/login" className="px-4 py-2 sm:px-5 sm:py-2.5 bg-foreground dark:bg-white hover:bg-primary dark:hover:bg-primary hover:text-white dark:hover:text-white text-background dark:text-black rounded-lg transition-all duration-300 font-bold">
            登入
          </Link>
        )}
      </div>
    </nav>
  )
}
