'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

// Register User
export async function register(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const username = formData.get('username') as string

  if (!email || !password || !username) {
    return { error: '請填寫所有欄位' }
  }

  const supabase = await createClient()
  const supabaseAdmin = createAdminClient()

  // Check if username exists in public.users
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('username')
    .eq('username', username)
    .maybeSingle()

  if (existingUser) {
    return { error: '帳號已存在' }
  }

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
        display_name: username,
      },
    },
  })

  if (error) {
    if (error.message.includes('Password should be at least 6 characters')) {
      return { error: '密碼長度不足 6 個字' }
    }
    if (error.message.includes('User already registered')) {
      return { error: '電子郵件已被註冊' }
    }
    console.error('Error registering user:', error)
    return { error: '註冊失敗，請稍後再試' }
  }

  return { success: true, message: '註冊成功！請至電子信箱驗證您的帳號。' }
}

// Standard Login
export async function login(formData: FormData) {
  let identifier = formData.get('email') as string
  const password = formData.get('password') as string

  if (!identifier || !password) {
    return { error: '請填寫所有欄位' }
  }

  const supabase = await createClient()

  // If identifier is not an email, treat it as a username and look up the email
  if (!identifier.includes('@')) {
    const supabaseAdmin = createAdminClient()
    const { data: userRow, error: lookupError } = await supabaseAdmin
      .from('users')
      .select('email')
      .eq('username', identifier)
      .single()

    if (lookupError || !userRow?.email) {
      return { error: '帳號或密碼錯誤' }
    }
    identifier = userRow.email
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: identifier,
    password,
  })

  if (error) {
    if (error.message.includes('Email not confirmed')) {
      return { error: '您的電子郵件尚未驗證，請先到信箱收信並點擊驗證連結。' }
    }
    return { error: '帳號或密碼錯誤' }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}
