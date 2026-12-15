'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { sanitizeUrl } from '@/utils/url'

const PUBLIC_USER_COLUMNS = 'user_id, username, display_name, is_official, elo_rating, debate_wins, debate_losses, debate_draws'
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALLOWED_AVATAR_TYPES = new Set(['default', 'character', 'emoji', 'google'])

export async function getUserInfo(username: string) {
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('users')
    .select(PUBLIC_USER_COLUMNS)
    .eq('username', username)
    .single()

  if (error) {
    console.error('Error getting user info:', error)
    return null
  }
  return data
}

export async function getUserInfoById(userId: string) {
  const supabaseAdmin = createAdminClient()
  let { data, error } = await supabaseAdmin
    .from('users')
    .select(PUBLIC_USER_COLUMNS)
    .eq('user_id', userId)
    .single()

  if (!data) {
    // Fallback to username
    const res = await supabaseAdmin
      .from('users')
      .select(PUBLIC_USER_COLUMNS)
      .eq('username', userId)
      .single()
    data = res.data
    error = res.error
  }

  if (error) {
    console.error('Error getting user info by ID:', error)
    return null
  }
  return data
}

export async function getOfficialAuthors() {
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('username')
    .eq('is_official', true)

  if (error) {
    console.error('Error getting official authors:', error)
    return []
  }
  return data.map((u) => u.username)
}

export async function getAllUsers() {
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('users')
    .select(PUBLIC_USER_COLUMNS)

  if (error || !data) {
    console.error('Error getting all users:', error)
    return []
  }
  return data
}

export async function updateUserAvatar(userId: string, avatarType: string, avatarValue: string) {
  if (!userId) return { error: 'User ID is required' }

  if (!ALLOWED_AVATAR_TYPES.has(avatarType)) {
    return { error: '無效的頭像類型' }
  }

  const trimmedValue = typeof avatarValue === 'string' ? avatarValue.trim() : ''
  if (trimmedValue.length > 20) {
    return { error: '頭像內容過長' }
  }
  if ((avatarType === 'character' || avatarType === 'emoji') && !trimmedValue) {
    return { error: '請輸入頭像內容' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || user.id !== userId) {
    return { error: '未經授權的操作' }
  }

  // We use the normal client for self-update, updating `user_metadata` via supabase.auth.updateUser().
  const { error } = await supabase.auth.updateUser({
    data: {
      avatar_type: avatarType,
      avatar_value: trimmedValue
    }
  })

  if (error) {
    console.error('Error updating user avatar:', error)
    return { error: '更新頭像失敗，請稍後再試' }
  }

  return { success: true }
}

export async function getUserAvatarMetadata(userId: string) {
  if (typeof userId !== 'string' || !UUID_REGEX.test(userId)) {
    return null
  }

  const supabaseAdmin = createAdminClient()

  const { data: { user }, error } = await supabaseAdmin.auth.admin.getUserById(userId)

  if (error || !user) {
    console.error('Error fetching user avatar metadata:', error)
    return null
  }

  const rawAvatarUrl =
    typeof user.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : undefined
  const sanitizedUrl = rawAvatarUrl ? sanitizeUrl(rawAvatarUrl, '') : ''
  const safeAvatarUrl =
    sanitizedUrl.startsWith('http://') || sanitizedUrl.startsWith('https://')
      ? sanitizedUrl
      : undefined

  return {
    avatar_type: user.user_metadata?.avatar_type,
    avatar_value: user.user_metadata?.avatar_value,
    avatar_url: safeAvatarUrl
  }
}
