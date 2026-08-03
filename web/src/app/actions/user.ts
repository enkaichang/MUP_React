'use server'

import { createClient } from '@/utils/supabase/server'

export async function getUserInfo(username: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('username', username)
    .single()

  if (error) {
    console.error('Error getting user info:', error)
    return null
  }
  return data
}

export async function getUserInfoById(userId: string) {
  const supabase = await createClient()
  let { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (!data) {
    // Fallback to username
    const res = await supabase
      .from('users')
      .select('*')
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
  const supabase = await createClient()
  const { data, error } = await supabase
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
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('users')
    .select('*')

  if (error) {
    console.error('Error getting all users:', error)
    return []
  }
  // Remove password field if it exists
  return data.map((u) => {
    const { password, ...rest } = u
    return rest
  })
}

export async function updateUserDebateStats(userId: string, eloRating: number, wins: number, losses: number, draws: number) {
  if (!userId) return

  const supabase = await createClient()
  const payload = {
    elo_rating: eloRating,
    debate_wins: wins,
    debate_losses: losses,
    debate_draws: draws
  }

  const { error } = await supabase
    .from('users')
    .update(payload)
    .eq('user_id', userId)

  if (error) {
    // Fallback to username
    await supabase
      .from('users')
      .update(payload)
      .eq('username', userId)
  }
}

export async function updateUserAvatar(userId: string, avatarType: string, avatarValue: string) {
  if (!userId) return { error: 'User ID is required' }
  
  const supabase = await createClient()
  
  // We use the normal client for self-update, but wait, updating `user_metadata` 
  // via normal client is done by supabase.auth.updateUser() which requires an active session.
  // In server actions, the session is tied to the user making the request.
  const { error } = await supabase.auth.updateUser({
    data: { 
      avatar_type: avatarType, 
      avatar_value: avatarValue 
    }
  })

  if (error) {
    console.error('Error updating user avatar:', error)
    return { error: error.message }
  }
  
  return { success: true }
}

export async function getUserAvatarMetadata(userId: string) {
  // To get another user's metadata, we need to use the admin client
  const { createClient: createAdminClient } = await import('@supabase/supabase-js')
  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: { user }, error } = await supabaseAdmin.auth.admin.getUserById(userId)
  
  if (error || !user) {
    console.error('Error fetching user avatar metadata:', error)
    return null
  }
  
  return {
    avatar_type: user.user_metadata?.avatar_type,
    avatar_value: user.user_metadata?.avatar_value,
    avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture
  }
}
