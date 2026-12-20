'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { sanitizeUrl } from '@/utils/url'

const PUBLIC_USER_COLUMNS = 'user_id, username, display_name, is_official, elo_rating, debate_wins, debate_losses, debate_draws'
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALLOWED_AVATAR_TYPES = new Set(['default', 'character', 'emoji', 'google'])

export async function getUserInfo(username: string) {
  const trimmedUsername = typeof username === 'string' ? username.trim() : ''
  if (!trimmedUsername) return null

  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('users')
    .select(PUBLIC_USER_COLUMNS)
    .eq('username', trimmedUsername)
    .maybeSingle()

  if (error) {
    console.error('Error getting user info:', error)
    return null
  }
  return data
}

export async function getUserInfoById(userId: string) {
  const trimmedId = typeof userId === 'string' ? userId.trim() : ''
  if (!trimmedId) return null

  const supabaseAdmin = createAdminClient()

  if (UUID_REGEX.test(trimmedId)) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select(PUBLIC_USER_COLUMNS)
      .eq('user_id', trimmedId)
      .maybeSingle()

    if (error) {
      console.error('Error getting user info by ID:', error)
      return null
    }
    if (data) return data
  }

  const { data: fallbackData, error: fallbackError } = await supabaseAdmin
    .from('users')
    .select(PUBLIC_USER_COLUMNS)
    .eq('username', trimmedId)
    .maybeSingle()

  if (fallbackError) {
    console.error('Error getting user info by username:', fallbackError)
    return null
  }
  return fallbackData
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

  const identityUrls = (user.identities ?? []).flatMap((identity) => [
    identity?.identity_data?.avatar_url,
    identity?.identity_data?.picture,
  ])
  const rawAvatarUrl = [
    user.user_metadata?.avatar_url,
    user.user_metadata?.picture,
    ...identityUrls,
  ]
    .find((val): val is string => typeof val === 'string' && val.trim().length > 0)
    ?.trim()
  const sanitizedUrl = rawAvatarUrl ? sanitizeUrl(rawAvatarUrl, '') : ''
  const safeAvatarUrl =
    sanitizedUrl.startsWith('http://') || sanitizedUrl.startsWith('https://')
      ? sanitizedUrl
      : undefined

  const rawAvatarType = user.user_metadata?.avatar_type
  const avatarType =
    typeof rawAvatarType === 'string' && ALLOWED_AVATAR_TYPES.has(rawAvatarType)
      ? rawAvatarType
      : 'default'

  return {
    avatar_type: avatarType,
    avatar_value: typeof user.user_metadata?.avatar_value === 'string' ? user.user_metadata.avatar_value : '',
    avatar_url: safeAvatarUrl
  }
}

export async function updateDisplayName(displayName: string) {
  const trimmed = typeof displayName === 'string' ? displayName.trim() : ''
  if (!trimmed || trimmed.length > 30) {
    return { error: '顯示名稱長度須介於 1 到 30 個字元之間' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: '請先登入' }
  }

  const { data, error } = await supabase
    .from('users')
    .update({ display_name: trimmed })
    .eq('user_id', user.id)
    .select('user_id')
    .maybeSingle()

  if (error) {
    console.error('Error updating display name:', error)
    return { error: '更新顯示名稱失敗，請稍後再試' }
  }

  if (!data) {
    return { error: '找不到使用者資料' }
  }

  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/${encodeURIComponent(user.id)}`)
  return { success: true, displayName: trimmed }
}

export interface AdminArticleItem {
  id: string
  title: string
  author: string
  date: string
  views: number
  pinned: boolean
  disabled: boolean
}

export interface AdminUserItem {
  user_id: string
  username: string
  display_name: string | null
  email: string | null
  is_official: boolean
  role: string
}

export interface AdminOverviewStats {
  totalArticles: number
  totalViews: number
  totalUsers: number
  pinnedCount: number
  pinnedLimit: number
}

const ADMIN_PIN_LIMIT = 3

async function requireAdminAccess() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: '請先登入' as const }
  }

  const { data: profile, error } = await supabase
    .from('users')
    .select('is_official, role')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) {
    console.error('Error verifying admin access:', error)
    return { error: '驗證管理員權限失敗' as const }
  }

  if (!profile || (!profile.is_official && profile.role !== 'admin')) {
    return { error: '無管理員權限' as const }
  }

  return { user, profile }
}

export async function getAdminOverviewData(): Promise<{
  articles?: AdminArticleItem[]
  users?: AdminUserItem[]
  stats?: AdminOverviewStats
  error?: string
}> {
  const auth = await requireAdminAccess()
  if ('error' in auth) {
    return { error: auth.error }
  }

  const supabaseAdmin = createAdminClient()
  const [articlesRes, usersRes] = await Promise.all([
    supabaseAdmin
      .from('articles')
      .select('id, title, author, date, views, pinned, disabled')
      .order('pinned', { ascending: false })
      .order('date', { ascending: false }),
    supabaseAdmin
      .from('users')
      .select('user_id, username, display_name, email, is_official, role, created_at')
      .order('created_at', { ascending: false }),
  ])

  if (articlesRes.error || usersRes.error) {
    console.error('Error fetching admin overview data:', articlesRes.error || usersRes.error)
    return { error: '載入管理資料失敗，請稍後再試' }
  }

  const articles: AdminArticleItem[] = (articlesRes.data || []).map((a) => ({
    id: String(a.id),
    title: a.title || '未命名文章',
    author: a.author || '未知作者',
    date: a.date || '',
    views: Number(a.views) || 0,
    pinned: Boolean(a.pinned),
    disabled: Boolean(a.disabled),
  }))

  const users: AdminUserItem[] = (usersRes.data || []).map((u) => ({
    user_id: String(u.user_id),
    username: u.username || '',
    display_name: u.display_name ?? null,
    email: u.email ?? null,
    is_official: Boolean(u.is_official),
    role: u.role || 'user',
  }))

  const stats: AdminOverviewStats = {
    totalArticles: articles.length,
    totalViews: articles.reduce((sum, a) => sum + a.views, 0),
    totalUsers: users.length,
    pinnedCount: articles.filter((a) => a.pinned).length,
    pinnedLimit: ADMIN_PIN_LIMIT,
  }

  return { articles, users, stats }
}

export async function adminTogglePinArticle(articleId: string): Promise<{
  success?: boolean
  pinned?: boolean
  error?: string
}> {
  const trimmedId = typeof articleId === 'string' ? articleId.trim() : ''
  if (!trimmedId) {
    return { error: '無效的文章 ID' }
  }

  const auth = await requireAdminAccess()
  if ('error' in auth) {
    return { error: auth.error }
  }

  const supabaseAdmin = createAdminClient()
  const { data: article, error: fetchError } = await supabaseAdmin
    .from('articles')
    .select('id, pinned')
    .eq('id', trimmedId)
    .maybeSingle()

  if (fetchError) {
    console.error('Error fetching article for pin toggle:', fetchError)
    return { error: '查詢文章失敗，請稍後再試' }
  }

  if (!article) {
    return { error: '找不到該文章' }
  }

  const currentlyPinned = Boolean(article.pinned)
  const nextPinned = !currentlyPinned

  if (nextPinned) {
    const { count, error: countError } = await supabaseAdmin
      .from('articles')
      .select('id', { count: 'exact', head: true })
      .eq('pinned', true)

    if (countError) {
      console.error('Error counting pinned articles:', countError)
      return { error: '檢查置頂額度失敗，請稍後再試' }
    }

    if ((count || 0) >= ADMIN_PIN_LIMIT) {
      return { error: `已達到置頂上限（最多 ${ADMIN_PIN_LIMIT} 篇）` }
    }
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('articles')
    .update({ pinned: nextPinned })
    .eq('id', trimmedId)
    .eq('pinned', currentlyPinned)
    .select('id, pinned')
    .maybeSingle()

  if (updateError) {
    console.error('Error toggling pin state:', updateError)
    return { error: '更新置頂狀態失敗，請稍後再試' }
  }

  if (!updated) {
    return { error: '文章狀態已變更，請重新整理後再試' }
  }

  revalidatePath('/admin')
  revalidatePath('/forum')
  revalidatePath(`/forum/${trimmedId}`)

  return { success: true, pinned: Boolean(updated.pinned) }
}
