'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { createNotification } from '@/app/actions/notification'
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

export async function getAsyncDebateStanceCounts(
  articleIds: string[]
): Promise<Record<string, { pro: number; con: number; total: number }>> {
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(articleIds) ? articleIds : [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );

  if (uniqueIds.length === 0) return {};

  const countsMap: Record<string, { pro: number; con: number; total: number }> = {};
  for (const id of uniqueIds) {
    countsMap[id] = { pro: 0, con: 0, total: 0 };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('async_debate_posts')
    .select('article_id, stance')
    .in('article_id', uniqueIds)
    .is('parent_post_id', null);

  if (error || !data) {
    if (error) console.error('Error fetching async debate stance counts:', error);
    return countsMap;
  }

  for (const row of data as Array<{ article_id: string; stance: string }>) {
    const entry = countsMap[row.article_id];
    if (!entry) continue;
    if (row.stance === 'pro') {
      entry.pro += 1;
      entry.total += 1;
    } else if (row.stance === 'con') {
      entry.con += 1;
      entry.total += 1;
    }
  }

  return countsMap;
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
  let parentPostAuthorId: string | null = null;
  if (normalizedParentId) {
    const { data: parentPost, error: parentError } = await supabaseAdmin
      .from('async_debate_posts')
      .select('id, article_id, user_id')
      .eq('id', normalizedParentId)
      .maybeSingle();

    if (parentError || !parentPost) {
      return { error: '找不到要回覆的原論述' };
    }
    if (parentPost.article_id !== articleId) {
      return { error: '無法跨議題回覆論述' };
    }
    parentPostAuthorId = parentPost.user_id;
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

  if (normalizedParentId && parentPostAuthorId) {
    const { data: actorProfile } = await supabaseAdmin
      .from('users')
      .select('username, display_name')
      .eq('user_id', user.id)
      .maybeSingle();
    const actorName = actorProfile?.display_name || actorProfile?.username || '有人';
    await createNotification({
      userId: parentPostAuthorId,
      actorUserId: user.id,
      type: 'async_debate_reply',
      title: `${actorName} 回覆了你的非同步辯論觀點`,
      body: trimmedTitle,
      link: `/debate/async/${articleId}`,
      actorUsername: actorProfile?.username || null,
    });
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

  if (result.liked) {
    const [{ data: targetPost }, { data: actorProfile }] = await Promise.all([
      supabaseAdmin
        .from('async_debate_posts')
        .select('user_id, article_id, title')
        .eq('id', postId)
        .maybeSingle(),
      supabaseAdmin
        .from('users')
        .select('username, display_name')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    if (targetPost?.user_id) {
      const actorName = actorProfile?.display_name || actorProfile?.username || '有人';
      await createNotification({
        userId: targetPost.user_id,
        actorUserId: user.id,
        type: 'async_debate_like',
        title: `${actorName} 讚了你的非同步辯論觀點`,
        body: targetPost.title || null,
        link: `/debate/async/${targetPost.article_id}`,
        actorUsername: actorProfile?.username || null,
      });
    }
  }

  return {
    success: true,
    liked: Boolean(result.liked),
    liked_by_users: Array.isArray(result.liked_by_users) ? result.liked_by_users : [],
  };
}

export async function updateAsyncDebatePost(
  postId: string,
  title: string,
  content: string,
  stance: 'pro' | 'con'
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const normalizedPostId = typeof postId === 'string' ? postId.trim() : '';
  if (!normalizedPostId) return { error: 'Invalid post ID' };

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

  const { data: post, error: fetchError } = await supabase
    .from('async_debate_posts')
    .select('user_id')
    .eq('id', normalizedPostId)
    .maybeSingle();

  if (fetchError || !post) return { error: 'Post not found' };
  if (post.user_id !== user.id) return { error: 'Unauthorized' };

  const { data: updatedPost, error } = await supabase
    .from('async_debate_posts')
    .update({
      title: trimmedTitle,
      content: trimmedContent,
      stance,
      updated_at: new Date().toISOString(),
    })
    .eq('id', normalizedPostId)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error || !updatedPost) {
    console.error('Error updating async debate post:', error);
    return { error: '更新失敗，請稍後再試' };
  }

  return { success: true, post: updatedPost };
}

export async function deleteAsyncDebatePost(postId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };
  if (!postId || typeof postId !== 'string') return { error: 'Invalid post ID' };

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
