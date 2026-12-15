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
  if (!articleId || typeof articleId !== 'string') {
    return { error: '無效的文章 ID' };
  }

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

  const supabaseAdmin = createAdminClient();
  const { data: article, error: articleError } = await supabaseAdmin
    .from('articles')
    .select('id, disabled')
    .eq('id', articleId)
    .maybeSingle();

  if (articleError || !article || article.disabled === true) {
    return { error: '找不到此議題文章或文章已停用' };
  }

  const normalizedParentId = typeof parentPostId === 'string' && parentPostId.trim() ? parentPostId.trim() : null;
  if (normalizedParentId) {
    const { data: parentPost, error: parentError } = await supabaseAdmin
      .from('async_debate_posts')
      .select('id, article_id')
      .eq('id', normalizedParentId)
      .maybeSingle();

    if (parentError || !parentPost) {
      return { error: '找不到要回覆的原論述' };
    }
    if (parentPost.article_id !== articleId) {
      return { error: '無法跨議題回覆論述' };
    }
  }

  const newPost = {
    article_id: articleId,
    user_id: user.id,
    title: trimmedTitle,
    content: trimmedContent,
    stance,
    parent_post_id: normalizedParentId,
    liked_by_users: [] as string[],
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
  if (!postId || typeof postId !== 'string') return { error: 'Invalid post ID' };

  const supabaseAdmin = createAdminClient();
  const { data: rpcData, error } = await supabaseAdmin.rpc('toggle_async_debate_like', {
    p_post_id: postId,
    p_user_id: user.id,
  });

  if (error || !rpcData) {
    console.error('Error liking async debate post:', error);
    return { error: '操作失敗，請稍後再試' };
  }

  const result = rpcData as { liked?: boolean; liked_by_users?: string[]; error?: string };
  if (result.error) {
    return { error: result.error };
  }

  return {
    success: true,
    liked: Boolean(result.liked),
    liked_by_users: Array.isArray(result.liked_by_users) ? result.liked_by_users : [],
  };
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
