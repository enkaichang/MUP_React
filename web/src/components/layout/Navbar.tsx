import Link from 'next/link'
import Image from 'next/image'
import { NotificationDropdown } from '@/components/NotificationDropdown'
import { UserDropdown, type NavbarUser } from './UserDropdown'
import { MobileMenu } from './MobileMenu'
import { createClient } from '@/utils/supabase/server'
import { sanitizeUrl } from '@/utils/url'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  let navbarUser: NavbarUser | null = null
  if (user) {
    const { data: profile } = await supabase
      .from('users')
      .select('username, display_name, is_official')
      .eq('user_id', user.id)
      .maybeSingle()

    const meta = (user.user_metadata || {}) as Record<string, string | undefined>
    const displayName =
      profile?.display_name ||
      profile?.username ||
      meta.full_name ||
      meta.name ||
      meta.display_name ||
      meta.username ||
      user.email?.split('@')[0] ||
      'User'

    const identityAvatarUrls = (user.identities ?? []).flatMap((identity) => {
      const data = identity.identity_data as Record<string, unknown> | undefined
      return [data?.avatar_url, data?.picture]
    })
    const rawAvatarUrl =
      [meta.avatar_url, meta.picture, ...identityAvatarUrls].find(
        (val): val is string => typeof val === 'string' && val.trim().length > 0
      )?.trim() || ''

    navbarUser = {
      id: user.id,
      email: user.email ?? null,
      displayName,
      avatarType: meta.avatar_type || 'default',
      avatarValue: meta.avatar_value || '',
      avatarUrl: sanitizeUrl(rawAvatarUrl, ''),
      isOfficial: Boolean(profile?.is_official),
    }
  }

  return (
    <nav className="sticky top-0 z-[100] w-full px-4 sm:px-6 py-3.5 flex items-center justify-between text-sm font-medium tracking-tight bg-background/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-10">
        <Link href="/" className="flex items-center gap-3 group flex-shrink-0 min-h-[44px]">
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

      <div className="flex items-center gap-2 sm:gap-6">
        {navbarUser && <NotificationDropdown isAuthenticated userId={navbarUser.id} />}
        {navbarUser ? (
          <UserDropdown user={navbarUser} />
        ) : (
          <Link href="/login" className="inline-flex items-center justify-center min-h-[44px] px-3.5 sm:px-5 py-2 sm:py-2.5 bg-foreground dark:bg-white hover:bg-primary dark:hover:bg-primary hover:text-white dark:hover:text-white text-background dark:text-black rounded-full transition-all duration-300 font-bold whitespace-nowrap">
            登入
          </Link>
        )}
        <MobileMenu user={navbarUser} />
      </div>
    </nav>
  )
}