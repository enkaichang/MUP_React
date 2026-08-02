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
