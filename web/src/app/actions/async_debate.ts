'use server'

import { createClient } from '@/utils/supabase/server'
import { AsyncDebatePost } from '@/types/supabase'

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

  // Manually fetch author profiles to avoid FK schema cache issues
  const userIds = Array.from(new Set(data.map((item: any) => item.user_id).filter(Boolean)));
  
  const { data: usersData, error: usersError } = await supabase
    .from('users')
    .select('user_id, username, display_name, role')
    .in('user_id', userIds);

  const usersMap = new Map();
  if (!usersError && usersData) {
    usersData.forEach((u: any) => usersMap.set(u.user_id, u));
  }

  const posts: AsyncDebatePost[] = data.map((item: any) => ({
    ...item,
    author_profile: usersMap.get(item.user_id) || null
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

  const newPost = {
    article_id: articleId,
    user_id: user.id,
    title,
    content,
    stance,
    parent_post_id: parentPostId
  };

  const { data, error } = await supabase
    .from('async_debate_posts')
    .insert(newPost)
    .select()
    .single();

  if (error) return { error: error.message };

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

  const { error } = await supabase
    .from('async_debate_posts')
    .update({ liked_by_users: newLikes })
    .eq('id', postId);

  if (error) return { error: error.message };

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

  if (error) return { error: error.message };

  return { success: true };
}
