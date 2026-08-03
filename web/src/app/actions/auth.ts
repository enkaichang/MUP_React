'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import crypto from 'crypto'

// Register User
export async function register(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const username = formData.get('username') as string

  if (!email || !password || !username) {
    return { error: '請填寫所有欄位' }
  }

  const supabase = await createClient()

  // Check if username exists in public.users
  const { data: existingUser } = await supabase
    .from('users')
    .select('username')
    .eq('username', username)
    .single()

  if (existingUser) {
    return { error: '帳號已存在' }
  }

  const { data, error } = await supabase.auth.signUp({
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
    return { error: error.message }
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
    const { data: userRow, error: lookupError } = await supabase
      .from('users')
      .select('email')
      .eq('username', identifier)
      .single()

    if (lookupError || !userRow?.email) {
      return { error: '找不到此帳號名稱' }
    }
    identifier = userRow.email
  }

  const { data, error } = await supabase.auth.signInWithPassword({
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

// Student Instant Login
export async function studentInstantLogin(formData: FormData) {
  const studentId = formData.get('studentId') as string
  const displayName = formData.get('displayName') as string

  if (!studentId || !displayName) {
    return { error: '請填寫學號與姓名' }
  }

  const studentIdTrimmed = studentId.trim()
  const displayNameTrimmed = displayName.trim()

  if (!/^\\d{3}(?:55|50)\\d{3}$/.test(studentIdTrimmed)) {
    return { error: '學號格式錯誤' }
  }

  const syntheticEmail = `${studentIdTrimmed.toLowerCase()}@dcsh.tp.edu.tw`
  const supabase = await createClient()

  // 1. Check if user already exists
  const { data: existingUser } = await supabase
    .from('users')
    .select('*')
    .eq('email', syntheticEmail)
    .single()

  if (existingUser) {
    if (existingUser.display_name !== displayNameTrimmed) {
      return { error: '姓名不符，請確認學號與姓名是否正確' }
    }
    
    // Attempt to log them in if they already have an auth record
    // We need to know their password though. Since it was random, we can't easily sign in with it if they are logging out and logging back in...
    // Wait, in the Python code, student instant login bypassing password:
    // It actually creates a user, but on subsequent logins, how do they log in without a password?
    // In Supabase Auth, they must have a password or magic link.
    // If we want to simulate passwordless instant login, we could use a deterministic password or reset it.
    // Or, we could just issue them a magic link, but they can't check a synthetic email!
    // The Python code bypasses standard auth and just returns the user row, relying on Flask session.
    // In Next.js with Supabase SSR, we MUST sign them in with a password to get the JWT.
    
    // Solution: We will use a deterministic hash of the student ID as the password for student accounts, 
    // combined with a server secret to keep it secure. 
    // Or we reset their password on the fly using admin client and log them in!
  }
  
  // Actually, let's use the Admin API to ensure the user exists and set a known password just for this session, 
  // then sign them in with that password.
  const tempPassword = crypto.randomBytes(16).toString('hex')
  const adminClient = createAdminClient()

  let uid: string | null = null

  // Check if they exist in auth
  const { data: usersList, error: listError } = await adminClient.auth.admin.listUsers()
  
  if (listError) {
    return { error: '系統錯誤 (無法列出用戶)' }
  }

  const existingAuthUser = usersList.users.find((u) => u.email === syntheticEmail)

  if (existingAuthUser) {
    uid = existingAuthUser.id
    // Update password so we can sign in
    await adminClient.auth.admin.updateUserById(uid, { password: tempPassword })
  } else {
    // Create new user
    const { data: authData, error: createError } = await adminClient.auth.admin.createUser({
      email: syntheticEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        username: studentIdTrimmed,
        display_name: displayNameTrimmed,
        role: 'student'
      }
    })

    if (createError) {
      return { error: '建立學生帳號失敗' }
    }
    uid = authData.user.id
  }

  // Ensure public.users is updated
  await supabase.from('users').upsert({
    user_id: uid,
    username: displayNameTrimmed,
    email: syntheticEmail,
    display_name: displayNameTrimmed,
    is_official: false,
    role: 'student',
  }, { onConflict: 'user_id' })

  // Sign in with the temporary password
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: syntheticEmail,
    password: tempPassword,
  })

  if (signInError) {
    return { error: '登入失敗，請稍後再試' }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}
