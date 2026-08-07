import Link from 'next/link'
import Image from 'next/image'
import { NotificationDropdown } from '@/components/NotificationDropdown'
import { UserDropdown } from './UserDropdown'
import { MobileMenu } from './MobileMenu'
import { createClient } from '@/utils/supabase/server'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  let isOfficial = false
  if (user) {
    const { data: profile } = await supabase.from('users').select('is_official').eq('user_id', user.id).single()
    isOfficial = profile?.is_official || false
  }

  return (
    <nav className="sticky top-0 z-[100] w-full px-6 py-4 flex items-center justify-between text-sm font-medium tracking-tight bg-background/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-10">
        <Link href="/" className="flex items-center gap-3 group flex-shrink-0">
          <Image src="/logo.png" alt="數學無法黨 Logo" width={40} height={40} className="object-contain transition-transform group-hover:scale-105" />
          <div className="flex flex-col">
            <span className="font-bold text-base sm:text-lg text-foreground group-hover:text-primary transition-colors leading-tight font-display">
              數學無法黨
            </span>
            <span className="text-[7px] sm:text-[8px] text-muted-foreground tracking-[0.12em] sm:tracking-[0.15em] font-medium mt-[1px] uppercase">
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
          <UserDropdown user={user} isOfficial={isOfficial} />
        ) : (
          <Link href="/login" className="hidden sm:inline-flex px-4 py-2 sm:px-5 sm:py-2.5 bg-foreground dark:bg-white hover:bg-primary dark:hover:bg-primary hover:text-white dark:hover:text-white text-background dark:text-black rounded-full transition-all duration-300 font-bold">
            登入
          </Link>
        )}
        <MobileMenu user={user} isOfficial={isOfficial} />
      </div>
    </nav>
  )
}