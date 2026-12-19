import { randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'

async function withUniqueUsernameRetry<T extends { code?: string }>(
  baseName: string,
  userId: string,
  persist: (candidateUsername: string) => Promise<T | null>
): Promise<T | null> {
  let candidateUsername = baseName
  let lastError: T | null = null

  for (let attempt = 0; attempt <= 5; attempt++) {
    lastError = await persist(candidateUsername)
    if (!lastError || lastError.code !== '23505') {
      return lastError
    }
    candidateUsername = `${baseName}_${randomBytes(2).toString('hex')}`
  }

  if (lastError?.code === '23505') {
    lastError = await persist(`user_${userId.slice(0, 8)}`)
  }

  return lastError
}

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
        const meta = (user.user_metadata || {}) as Record<string, unknown>
        const identityDatas = (user.identities ?? []).map(
          (identity) => (identity?.identity_data ?? {}) as Record<string, unknown>
        )
        const googleName = [
          meta.full_name,
          meta.name,
          meta.user_name,
          ...identityDatas.flatMap((data) => [data.full_name, data.name, data.user_name]),
        ]
          .find((val): val is string => typeof val === 'string' && val.trim().length > 0)
          ?.trim()

        const email = user.email
        const displayName = googleName || email?.split('@')[0]?.trim() || '使用者'

        const supabaseAdmin = createAdminClient()

        // 檢查使用者是否已存在於 public.users，避免覆寫已存在的自訂帳號名稱
        const { data: existingUser } = await supabaseAdmin
          .from('users')
          .select('user_id, email, username, display_name')
          .eq('user_id', user.id)
          .maybeSingle()

        if (existingUser) {
          // 若資料庫 trigger 先以 email 建立預設紀錄，仍需補齊真實名稱，同時保留已自訂的名稱
          const normalizedEmail = (email || existingUser.email || '').trim().toLowerCase()
          const isEmailPlaceholder = (value: string | null | undefined) => {
            const trimmed = typeof value === 'string' ? value.trim() : ''
            if (!trimmed) return true
            return Boolean(normalizedEmail && trimmed.toLowerCase() === normalizedEmail)
          }

          const updates: { email?: string; display_name?: string; username?: string } = {}
          if (!existingUser.email && email) updates.email = email
          if (isEmailPlaceholder(existingUser.display_name)) updates.display_name = displayName

          const needsUsername = isEmailPlaceholder(existingUser.username)

          if (needsUsername) {
            const updateError = await withUniqueUsernameRetry(displayName, user.id, async (candidateUsername) => {
              const { error } = await supabaseAdmin
                .from('users')
                .update({ ...updates, username: candidateUsername })
                .eq('user_id', user.id)
              return error
            })
            if (updateError) {
              console.error('Error updating user record in auth callback:', updateError)
            }
          } else if (Object.keys(updates).length > 0) {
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
          const insertError = await withUniqueUsernameRetry(displayName, user.id, async (candidateUsername) => {
            const { error } = await supabaseAdmin.from('users').insert({
              user_id: user.id,
              email: email,
              username: candidateUsername,
              display_name: displayName,
              role: 'user',
            })
            return error
          })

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
