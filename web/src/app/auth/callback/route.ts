import { randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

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

        const supabaseAdmin = createAdminClient()

        // 檢查使用者是否已存在於 public.users，避免覆寫已存在的自訂帳號名稱
        const { data: existingUser } = await supabaseAdmin
          .from('users')
          .select('user_id, email, username, display_name')
          .eq('user_id', user.id)
          .maybeSingle()

        if (existingUser) {
          // 若已存在，僅更新缺少之 email 等欄位，保留原本的 username 與 display_name
          const updates: { email?: string } = {}
          if (!existingUser.email && email) updates.email = email
          if (Object.keys(updates).length > 0) {
            const { error: updateError } = await supabaseAdmin
              .from('users')
              .update(updates)
              .eq('user_id', user.id)
            if (updateError) {
              console.error('Error updating user record in auth callback:', updateError)
            }
          }
        } else {
          // 若為全新帳號，才建立新紀錄；若 username 重複 (23505)，自動加上隨機後綴重試
          let candidateUsername = displayName
          let insertError = null

          for (let attempt = 0; attempt <= 5; attempt++) {
            const { error } = await supabaseAdmin.from('users').insert({
              user_id: user.id,
              email: email,
              username: candidateUsername,
              display_name: displayName,
              role: 'user',
            })
            insertError = error
            if (!insertError || insertError.code !== '23505') {
              break
            }
            candidateUsername = `${displayName}_${randomBytes(2).toString('hex')}`
          }

          if (insertError?.code === '23505') {
            const { error: fallbackError } = await supabaseAdmin.from('users').insert({
              user_id: user.id,
              email: email,
              username: `user_${user.id.slice(0, 8)}`,
              display_name: displayName,
              role: 'user',
            })
            insertError = fallbackError
          }

          if (insertError) {
            console.error('Error inserting user record in auth callback:', insertError)
          }
        }
      }

      const rawNext = searchParams.get('next') ?? '/'
      let safeNext = '/'
      if (rawNext && !rawNext.includes('\\')) {
        try {
          const parsedNext = new URL(rawNext, origin)
          if (parsedNext.origin === origin && parsedNext.pathname.startsWith('/')) {
            safeNext = `${parsedNext.pathname}${parsedNext.search}${parsedNext.hash}`
          }
        } catch {
          safeNext = '/'
        }
      }

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
      const requestHost = new URL(request.url).host
      const allowedHosts = new Set<string>([
        requestHost,
        ...(process.env.ALLOWED_HOSTS?.split(',').map((h) => h.trim()).filter(Boolean) ?? []),
      ])
      if (siteUrl) {
        try {
          allowedHosts.add(new URL(siteUrl).host)
        } catch {
          // ignore invalid NEXT_PUBLIC_SITE_URL
        }
      }

      const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
      const isLocalEnv = process.env.NODE_ENV === 'development'

      let redirectBase = origin
      if (!isLocalEnv) {
        if (siteUrl) {
          redirectBase = siteUrl
        } else if (forwardedHost && allowedHosts.has(forwardedHost)) {
          redirectBase = `https://${forwardedHost}`
        }
      }

      return NextResponse.redirect(`${redirectBase}${safeNext}`)
    }
  }

  // 若驗證失敗或無授權碼，重導向至登入頁並帶上錯誤訊息
  return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
}
