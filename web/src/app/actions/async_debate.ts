'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { AsyncDebatePost, UserProfile } from '@/types/supabase'

interface AsyncDebatePostRow extends Omit<AsyncDebatePost, 'author_profile' | 'replies'> {
  author_profile?: UserProfile;
}

export async function getAsyncDebatePosts(articleId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('async_debate_posts')
    .select('*')
    .eq('article_id', articleId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching debate posts:', error);
    return [];
  }

  const rows = (data ?? []) as AsyncDebatePostRow[];

  // Manually fetch author profiles to avoid FK schema cache issues
  const userIds = Array.from(new Set(rows.map((item) => item.user_id).filter(Boolean)));
  
  const supabaseAdmin = createAdminClient();
  const { data: usersData, error: usersError } = userIds.length > 0
    ? await supabaseAdmin
        .from('users')
        .select('user_id, username, display_name')
        .in('user_id', userIds)
    : { data: [] as UserProfile[], error: null };

  const usersMap = new Map<string, UserProfile>();
  if (!usersError && usersData) {
    (usersData as UserProfile[]).forEach((u) => usersMap.set(u.user_id, u));
  }

  const posts: AsyncDebatePost[] = rows.map((item) => ({
    ...item,
    author_profile: usersMap.get(item.user_id) || undefined
  }));

  return posts;
}

export async function createAsyncDebatePost(
  articleId: string,
  title: string,
  content: string,
  stance: 'pro' | 'con' | 'neutral',
  parentPostId: string | null = null
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (!trimmedTitle || trimmedTitle.length > 200) {
    return { error: '標題長度須介於 1 到 200 字之間' };
  }
  if (!trimmedContent || trimmedContent.length > 10000) {
    return { error: '論述內容長度須介於 1 到 10000 字之間' };
  }
  if (stance !== 'pro' && stance !== 'con') {
    return { error: '無效的立場' };
  }

  const newPost = {
    article_id: articleId,
    user_id: user.id,
    title: trimmedTitle,
    content: trimmedContent,
    stance,
    parent_post_id: parentPostId
  };

  const { data, error } = await supabase
    .from('async_debate_posts')
    .insert(newPost)
    .select()
    .single();

  if (error) {
    console.error('Error creating async debate post:', error);
    return { error: '發布失敗，請稍後再試' };
  }

  return { success: true, post: data };
}

export async function likeAsyncDebatePost(postId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: post, error: fetchError } = await supabase
    .from('async_debate_posts')
    .select('liked_by_users')
    .eq('id', postId)
    .single();

  if (fetchError || !post) return { error: 'Post not found' };

  const currentLikes = Array.isArray(post.liked_by_users) ? post.liked_by_users : [];
  let newLikes = [...currentLikes];

  if (newLikes.includes(user.id)) {
    newLikes = newLikes.filter(uid => uid !== user.id);
  } else {
    newLikes.push(user.id);
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from('async_debate_posts')
    .update({ liked_by_users: newLikes })
    .eq('id', postId);

  if (error) {
    console.error('Error liking async debate post:', error);
    return { error: '操作失敗，請稍後再試' };
  }

  return { success: true };
}

export async function deleteAsyncDebatePost(postId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: post, error: fetchError } = await supabase
    .from('async_debate_posts')
    .select('user_id')
    .eq('id', postId)
    .single();

  if (fetchError || !post) return { error: 'Post not found' };
  
  if (post.user_id !== user.id) return { error: 'Unauthorized' };

  const { error } = await supabase
    .from('async_debate_posts')
    .delete()
    .eq('id', postId);

  if (error) {
    console.error('Error deleting async debate post:', error);
    return { error: '刪除失敗，請稍後再試' };
  }

  return { success: true };
}
