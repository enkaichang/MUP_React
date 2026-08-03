import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    
    if (!error) {
      // 取得剛登入的使用者資訊
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const meta = user.user_metadata || {}
        const email = user.email
        const displayName = meta.full_name || meta.name || meta.user_name || email?.split('@')[0] || '使用者'
        const avatarUrl = meta.avatar_url || meta.picture || ''

        const supabaseAdmin = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        )

        // 自動同步/新增資料至 public.users 資料表 (使用 admin 權限避開 RLS)
        await supabaseAdmin.from('users').upsert(
          {
            user_id: user.id,
            email: email,
            username: displayName,
            display_name: displayName,
            role: 'user',
          },
          { onConflict: 'user_id', ignoreDuplicates: false }
        )
      }

      const forwardedHost = request.headers.get('x-forwarded-host')
      const isLocalEnv = process.env.NODE_ENV === 'development'
      
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`)
      } else {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  // 若驗證失敗或無授權碼，重導向至登入頁並帶上錯誤訊息
  return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
}
