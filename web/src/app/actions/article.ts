'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { countArticleComments } from '@/utils/articleStats'
import { createNotification } from '@/app/actions/notification'
import { Article, ArticleWithScore, Comment, CommentReply, Poll, NewsQuote, AsyncDebatePost } from '@/types/supabase'

interface ArticleTitleRow {
  id: string;
  title: string;
  disabled?: boolean;
}

export interface PollInputOption {
  id?: number;
  text: string;
}

export interface PollInput {
  options: PollInputOption[];
}

type AsyncDebatePostRow = Omit<AsyncDebatePost, 'author_profile' | 'replies'>;

const GRAVITY = 1.8;
const COMMENT_WEIGHT = 20;
const LIKE_WEIGHT = 10;
const BASE_SCORE = 20;
const MAX_ARTICLE_CONTENT_LENGTH = 500000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) return true;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('\\');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveArticleImgs(imgs: string[] | undefined, content: string): string[] {
  const sanitized = Array.isArray(imgs)
    ? imgs
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => isSafeImageSrc(item))
        .slice(0, 10)
    : [];

  if (sanitized.length > 0) return sanitized;

  const imgMatch = content.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1] && isSafeImageSrc(imgMatch[1])) {
    return [imgMatch[1].trim()];
  }
  return [];
}

function normalizePollInput(
  pollInput: PollInput | null | undefined,
  existingPoll?: Poll | null
): { poll?: Poll | null; error?: string } {
  if (pollInput === undefined) return { poll: undefined };
  if (pollInput === null) return { poll: null };

  const rawOptions = Array.isArray(pollInput.options) ? pollInput.options : [];
  const cleaned = rawOptions
    .map((opt) => ({
      id: typeof opt?.id === 'number' && Number.isFinite(opt.id) ? opt.id : undefined,
      text: typeof opt?.text === 'string' ? opt.text.trim().slice(0, 120) : '',
    }))
    .filter((opt) => opt.text.length > 0);

  if (cleaned.length < 2 || cleaned.length > 6) {
    return { error: '投票選項數量須介於 2 到 6 個之間' };
  }

  const existingVotesById = new Map<number, string[]>();
  let maxId = 0;
  for (const existingOpt of existingPoll?.options || []) {
    if (typeof existingOpt.id === 'number' && Number.isFinite(existingOpt.id)) {
      maxId = Math.max(maxId, existingOpt.id);
      existingVotesById.set(existingOpt.id, Array.isArray(existingOpt.votes) ? existingOpt.votes : []);
    }
  }

  const usedIds = new Set<number>();
  const options = cleaned.map((opt) => {
    let optionId = opt.id;
    if (optionId === undefined || optionId <= 0 || usedIds.has(optionId)) {
      maxId += 1;
      while (usedIds.has(maxId)) maxId += 1;
      optionId = maxId;
    }
    usedIds.add(optionId);
    return {
      id: optionId,
      text: opt.text,
      votes: existingVotesById.get(optionId) || [],
    };
  });

  return { poll: { options } };
}

async function resolveTargetUserId(identifier?: string | null): Promise<string | null> {
  if (!identifier || typeof identifier !== 'string') return null;
  const trimmed = identifier.trim();
  if (!trimmed) return null;

  const supabaseAdmin = createAdminClient();
  if (UUID_REGEX.test(trimmed)) {
    const { data } = await supabaseAdmin
      .from('users')
      .select('user_id')
      .eq('user_id', trimmed)
      .maybeSingle();
    return data?.user_id || trimmed;
  }

  const { data } = await supabaseAdmin
    .from('users')
    .select('user_id')
    .eq('username', trimmed)
    .maybeSingle();
  return data?.user_id || null;
}

function calculateScore(article: Article): number {
  if (article.disabled || article.isPlaceholder) {
    return -1;
  }

  const V = article.views || 0;
  const C = countArticleComments(article.comments || []);
  const L = Array.isArray(article.likes) ? article.likes.length : 0;

  let articleDate = new Date(article.date);
  if (isNaN(articleDate.getTime())) {
    articleDate = new Date();
  }

  const now = new Date();
  let T = (now.getTime() - articleDate.getTime()) / (1000 * 3600); // hours
  if (T < 0) {
    T = 0;
  }

  const numerator = (V * 1) + (L * LIKE_WEIGHT) + (C * COMMENT_WEIGHT) + BASE_SCORE;
  const denominator = Math.pow((T + 2), GRAVITY);

  return numerator / denominator;
}

export async function getArticles(board?: string, search?: string): Promise<ArticleWithScore[]> {
  const supabase = await createClient();

  let query = supabase
    .from('articles')
    .select('*')
    .eq('disabled', false)
    .order('pinned', { ascending: false })
    .order('date', { ascending: false })
    .limit(100);

  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  if (trimmedSearch) {
    const safePattern = trimmedSearch
      .replace(/[(),]/g, ' ')
      .replace(/[\\%_]/g, '\\$&')
      .trim();
    if (safePattern) {
      query = query.or(`title.ilike.%${safePattern}%,content.ilike.%${safePattern}%`);
    }
  }

  const { data: articles, error } = await query;

  if (error || !articles) {
    console.error('Error fetching articles:', error);
    return [];
  }

  let filtered = (articles as Article[]).filter(a => !a.disabled);

  if (board) {
    filtered = filtered.filter(a => {
      const tags = (a.hashtags || []) as string[];
      return tags.some(tag => {
        if (board === '社會議題') return tag.includes('社會');
        if (board === '財經') return tag.includes('財經');
        return tag === board;
      });
    });
  }

  if (trimmedSearch) {
    const keyword = trimmedSearch.toLowerCase();
    filtered = filtered.filter(a => {
      const titleMatch = a.title?.toLowerCase().includes(keyword);
      const contentText = (a.content || '').replace(/<[^>]*>?/gm, '').toLowerCase();
      const contentMatch = contentText.includes(keyword);
      return titleMatch || contentMatch;
    });
  }

  const sortedArticles: ArticleWithScore[] = filtered.map(a => {
    return {
      ...a,
      _score: calculateScore(a),
      _comment_count: countArticleComments(a.comments || [])
    };
  });

  sortedArticles.sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return (b._score || 0) - (a._score || 0);
  });

  return sortedArticles;
}

export async function getArticle(id: string): Promise<ArticleWithScore | null> {
  if (!id || typeof id !== 'string' || !id.trim()) {
    return null;
  }

  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from('articles')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    return null;
  }

  const article = data as Article;
  if (article.disabled) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from('users')
      .select('username, is_official')
      .eq('user_id', user.id)
      .single();

    const isOwner = article.author === profile?.username || article.author === user.id;
    if (!profile?.is_official && !isOwner) {
      return null;
    }
  }

  return {
    ...article,
    views: article.views || 0,
    _score: calculateScore(article),
    _comment_count: countArticleComments(article.comments || [])
  };
}

export async function incrementArticleViews(id: string): Promise<void> {
  if (!id || typeof id !== 'string' || !id.trim()) return;

  try {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin
      .from('articles')
      .select('views, disabled')
      .eq('id', id)
      .maybeSingle();

    if (error || !data || data.disabled) return;

    const { error: updateError } = await supabaseAdmin
      .from('articles')
      .update({ views: (data.views || 0) + 1 })
      .eq('id', id);

    if (updateError) {
      console.error('Error incrementing article views:', updateError);
    }
  } catch (err) {
    console.error('incrementArticleViews error:', err);
  }
}

export async function likeArticle(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase
    .from('articles')
    .select('likes, author, title')
    .eq('id', id)
    .single();

  if (error || !data) return false;

  const currentLikes = Array.isArray(data.likes) ? data.likes : [];
  const wasLiked = currentLikes.includes(username);
  let newLikes = [...currentLikes];

  if (wasLiked) {
    newLikes = newLikes.filter(uid => uid !== username);
  } else {
    newLikes.push(username);
  }

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin
    .from('articles')
    .update({ likes: newLikes })
    .eq('id', id);

  if (updateError) return false;

  if (!wasLiked && data.author) {
    const targetUserId = await resolveTargetUserId(data.author);
    if (targetUserId) {
      await createNotification({
        userId: targetUserId,
        actorUserId: user.id,
        type: 'article_like',
        title: `${username} 對你的文章按讚`,
        body: data.title || null,
        link: `/forum/${id}`,
        actorUsername: username,
      });
    }
  }

  revalidatePath(`/forum/${id}`);
  return true;
}

export async function addComment(id: string, text: string): Promise<{ success: boolean; id?: string; error?: string }> {
  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText || trimmedText.length > 2000) {
    return { success: false, error: '留言內容須介於 1 到 2000 字之間' };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { success: false, error: '請先登入' };

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase
    .from('articles')
    .select('comments, author, title')
    .eq('id', id)
    .single();

  if (error || !data) return { success: false, error: '找不到文章' };

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  
  const newComment: Comment = {
    id: crypto.randomUUID(),
    author: username,
    text: trimmedText,
    date: new Date().toISOString(),
    likes: [],
    replies: []
  };

  const newComments = [...currentComments, newComment];

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin
    .from('articles')
    .update({ comments: newComments })
    .eq('id', id);

  if (updateError) {
    console.error('Error adding comment:', updateError);
    return { success: false, error: '留言失敗，請稍後再試' };
  }

  if (data.author) {
    const targetUserId = await resolveTargetUserId(data.author);
    if (targetUserId) {
      await createNotification({
        userId: targetUserId,
        actorUserId: user.id,
        type: 'article_comment',
        title: `${username} 在「${data.title || '文章'}」發表了留言`,
        body: trimmedText.slice(0, 120),
        link: `/forum/${id}`,
        actorUsername: username,
      });
    }
  }

  revalidatePath(`/forum/${id}`);
  return { success: true, id: newComment.id };
}

export async function deleteCommentAction(articleId: string, commentId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  const targetComment = currentComments.find(c => c.id === commentId);
  if (!targetComment || targetComment.author !== username) return false;

  const newComments = currentComments.filter(c => c.id !== commentId);

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function editCommentAction(articleId: string, commentId: string, newText: string): Promise<boolean> {
  const trimmedText = typeof newText === 'string' ? newText.trim() : '';
  if (!trimmedText || trimmedText.length > 2000) return false;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let updated = false;
  const newComments = currentComments.map(c => {
    if (c.id === commentId && c.author === username) {
      updated = true;
      return { ...c, text: trimmedText };
    }
    return c;
  });

  if (!updated) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function likeCommentAction(articleId: string, commentId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments, title').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let found = false;
  let addedLike = false;
  let commentAuthor: string | null = null;
  let commentText = '';
  const newComments = currentComments.map(c => {
    if (c.id === commentId) {
      found = true;
      commentAuthor = c.author;
      commentText = c.text || '';
      const likes = c.likes || [];
      if (likes.includes(username)) {
        return { ...c, likes: likes.filter(uid => uid !== username) };
      } else {
        addedLike = true;
        return { ...c, likes: [...likes, username] };
      }
    }
    return c;
  });

  if (!found) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  if (addedLike && commentAuthor) {
    const targetUserId = await resolveTargetUserId(commentAuthor);
    if (targetUserId) {
      await createNotification({
        userId: targetUserId,
        actorUserId: user.id,
        type: 'comment_like',
        title: `${username} 對你的留言按讚`,
        body: commentText.slice(0, 120) || data.title || null,
        link: `/forum/${articleId}`,
        actorUsername: username,
      });
    }
  }

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function addReplyAction(articleId: string, commentId: string, text: string): Promise<{ success: boolean; id?: string; error?: string }> {
  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText || trimmedText.length > 2000) {
    return { success: false, error: '回覆內容須介於 1 到 2000 字之間' };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: '請先登入' };

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments, title').eq('id', articleId).single();
  if (error || !data) return { success: false, error: '找不到文章' };

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  const newReply: CommentReply = {
    id: crypto.randomUUID(),
    author: username,
    text: trimmedText,
    date: new Date().toISOString(),
    likes: []
  };

  let found = false;
  let parentAuthor: string | null = null;
  const newComments = currentComments.map(c => {
    if (c.id === commentId) {
      found = true;
      parentAuthor = c.author;
      return { ...c, replies: [...(c.replies || []), newReply] };
    }
    return c;
  });

  if (!found) return { success: false, error: '找不到該留言' };

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) {
    console.error('Error adding reply:', updateError);
    return { success: false, error: '回覆失敗，請稍後再試' };
  }

  if (parentAuthor) {
    const targetUserId = await resolveTargetUserId(parentAuthor);
    if (targetUserId) {
      await createNotification({
        userId: targetUserId,
        actorUserId: user.id,
        type: 'comment_reply',
        title: `${username} 回覆了你在「${data.title || '文章'}」的留言`,
        body: trimmedText.slice(0, 120),
        link: `/forum/${articleId}`,
        actorUsername: username,
      });
    }
  }

  revalidatePath(`/forum/${articleId}`);
  return { success: true, id: newReply.id };
}

export async function likeReplyAction(articleId: string, commentId: string, replyId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments, title').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let found = false;
  let addedLike = false;
  let replyAuthor: string | null = null;
  let replyText = '';

  const newComments = currentComments.map(c => {
    if (c.id !== commentId) return c;
    const updatedReplies = (c.replies || []).map(r => {
      if (r.id !== replyId) return r;
      found = true;
      replyAuthor = r.author;
      replyText = r.text || '';
      const likes = Array.isArray(r.likes) ? r.likes : [];
      if (likes.includes(username)) {
        return { ...r, likes: likes.filter(uid => uid !== username) };
      }
      addedLike = true;
      return { ...r, likes: [...likes, username] };
    });
    return { ...c, replies: updatedReplies };
  });

  if (!found) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  if (addedLike && replyAuthor) {
    const targetUserId = await resolveTargetUserId(replyAuthor);
    if (targetUserId) {
      await createNotification({
        userId: targetUserId,
        actorUserId: user.id,
        type: 'reply_like',
        title: `${username} 對你的回覆按讚`,
        body: replyText.slice(0, 120) || data.title || null,
        link: `/forum/${articleId}`,
        actorUsername: username,
      });
    }
  }

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function editReplyAction(articleId: string, commentId: string, replyId: string, newText: string): Promise<boolean> {
  const trimmedText = typeof newText === 'string' ? newText.trim() : '';
  if (!trimmedText || trimmedText.length > 2000) return false;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let updated = false;
  const newComments = currentComments.map(c => {
    if (c.id !== commentId) return c;
    const updatedReplies = (c.replies || []).map(r => {
      if (r.id === replyId && (r.author === username || r.author === user.id)) {
        updated = true;
        return { ...r, text: trimmedText };
      }
      return r;
    });
    return { ...c, replies: updatedReplies };
  });

  if (!updated) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function deleteReplyAction(articleId: string, commentId: string, replyId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let deleted = false;
  const newComments = currentComments.map(c => {
    if (c.id !== commentId) return c;
    const replies = c.replies || [];
    const targetReply = replies.find(r => r.id === replyId);
    if (!targetReply || (targetReply.author !== username && targetReply.author !== user.id)) {
      return c;
    }
    deleted = true;
    return { ...c, replies: replies.filter(r => r.id !== replyId) };
  });

  if (!deleted) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  if (updateError) return false;

  revalidatePath(`/forum/${articleId}`);
  return true;
}

export async function createArticle(
  title: string,
  content: string,
  hashtags: string[],
  async_debate: { title: string; background: string; bg_image?: string } | null,
  news_quote: NewsQuote[],
  poll?: PollInput | null,
  imgs?: string[]
) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (!trimmedTitle || trimmedTitle.length > 200) {
    return { error: '文章標題長度須介於 1 到 200 字之間' };
  }
  if (!trimmedContent || trimmedContent.length > MAX_ARTICLE_CONTENT_LENGTH) {
    return { error: '文章內容不可為空或過長' };
  }

  const pollResult = normalizePollInput(poll);
  if (pollResult.error) {
    return { error: pollResult.error };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: profile } = await supabase.from('users').select('username, is_official').eq('user_id', user.id).single();
  
  if (!profile?.is_official) {
    return { error: '只有官方帳號才能發文' };
  }
  
  const username = profile?.username || user.id;
  const sanitizedHashtags = Array.isArray(hashtags)
    ? hashtags.filter((t): t is string => typeof t === 'string').map(t => t.trim()).filter(Boolean).slice(0, 20)
    : [];
  const resolvedImgs = resolveArticleImgs(imgs, trimmedContent);

  const newArticle = {
    id: crypto.randomUUID(),
    title: trimmedTitle,
    content: trimmedContent,
    hashtags: sanitizedHashtags,
    poll: pollResult.poll ?? null,
    async_debate,
    news_quote,
    author: username,
    date: new Date().toISOString(),
    imgs: resolvedImgs,
    ai_summary: '',
    likes: [],
    comments: [],
    views: 0,
    pinned: false,
    disabled: false,
    comment_summary: null
  };

  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from('articles')
    .insert(newArticle)
    .select()
    .single();

  if (error) {
    console.error('Error creating article:', error);
    return { error: '發文失敗，請稍後再試' };
  }

  revalidatePath('/forum');
  return { success: true, article: data };
}

export async function deleteArticle(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: article, error: fetchError } = await supabase
    .from('articles')
    .select('author')
    .eq('id', id)
    .single();

  if (fetchError || !article) return { error: 'Article not found' };
  
  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  if (article.author !== username && article.author !== user.id) return { error: 'Unauthorized' };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from('articles')
    .update({ disabled: true })
    .eq('id', id);

  if (error) {
    console.error('Error deleting article:', error);
    return { error: '刪除文章失敗，請稍後再試' };
  }

  revalidatePath('/forum');
  revalidatePath(`/forum/${id}`);
  return { success: true };
}

export async function getUserArticles(identifier: string, fallbackIdentifier?: string) {
  const uniqueIds = Array.from(
    new Set(
      [identifier, fallbackIdentifier]
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter(Boolean)
    )
  );
  if (uniqueIds.length === 0) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .in('author', uniqueIds)
    .eq('disabled', false)
    .order('date', { ascending: false });

  if (error || !data) return [];
  return data;
}

export async function getUserDebatePosts(userId: string) {
  const supabase = await createClient();
  const supabaseAdmin = createAdminClient();

  // Get user_id from username
  const { data: profile } = await supabaseAdmin
    .from('users')
    .select('user_id')
    .eq('username', userId)
    .single();

  const uid = profile?.user_id || userId;

  const { data, error } = await supabase
    .from('async_debate_posts')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const postRows = data as AsyncDebatePostRow[];

  // Fetch parent article titles & disabled flags
  const articleIds = Array.from(new Set(postRows.map((p) => p.article_id).filter(Boolean)));
  const { data: articles } = articleIds.length > 0
    ? await supabaseAdmin
        .from('articles')
        .select('id, title, disabled')
        .in('id', articleIds)
    : { data: [] as ArticleTitleRow[] };

  const articleMap = new Map(
    ((articles || []) as ArticleTitleRow[]).map((a) => [a.id, { title: a.title, disabled: Boolean(a.disabled) }])
  );

  return postRows
    .filter((post) => {
      const parent = articleMap.get(post.article_id);
      return Boolean(parent && !parent.disabled);
    })
    .map((post) => ({
      ...post,
      article_title: articleMap.get(post.article_id)?.title || '未知文章',
    }));
}

export async function votePoll(articleId: string, optionId: number): Promise<{ success: boolean; message?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { success: false, message: 'Not authenticated' };

  const { data, error } = await supabase
    .from('articles')
    .select('poll')
    .eq('id', articleId)
    .single();

  if (error || !data || !data.poll) return { success: false, message: 'Poll not found' };

  const poll = data.poll as Poll;
  if (!poll.options || !Array.isArray(poll.options)) {
    return { success: false, message: 'Invalid poll structure' };
  }

  // Remove user from all options, then add to the selected one (or toggle if clicking the same?)
  // Actually, standard behavior: if clicking the same, maybe do nothing or toggle. 
  // Let's implement radio button behavior (switch vote). If clicking the same, we toggle off.
  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const newOptions = poll.options.map(opt => {
    const votes = Array.isArray(opt.votes) ? opt.votes : [];
    if (opt.id === optionId) {
      if (votes.includes(username)) {
        // Toggle off
        return { ...opt, votes: votes.filter(uid => uid !== username) };
      } else {
        // Vote for this option
        return { ...opt, votes: [...votes, username] };
      }
    } else {
      // Remove from other options
      return { ...opt, votes: votes.filter(uid => uid !== username) };
    }
  });

  const newPoll: Poll = { ...poll, options: newOptions };

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin
    .from('articles')
    .update({ poll: newPoll })
    .eq('id', articleId);

  if (updateError) {
    console.error('Error voting poll:', updateError);
    return { success: false, message: '投票失敗，請稍後再試' };
  }

  return { success: true };
}

export async function editArticle(
  id: string,
  title: string,
  content: string,
  hashtags: string[],
  async_debate: { title: string; background: string; bg_image?: string } | null,
  news_quote: NewsQuote[],
  poll?: PollInput | null,
  imgs?: string[]
) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (!trimmedTitle || trimmedTitle.length > 200) {
    return { error: '文章標題長度須介於 1 到 200 字之間' };
  }
  if (!trimmedContent || trimmedContent.length > MAX_ARTICLE_CONTENT_LENGTH) {
    return { error: '文章內容不可為空或過長' };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: article, error: fetchError } = await supabase
    .from('articles')
    .select('author, poll')
    .eq('id', id)
    .single();

  if (fetchError || !article) return { error: 'Article not found' };
  
  const { data: profile } = await supabase.from('users').select('username, is_official').eq('user_id', user.id).single();
  
  if (!profile?.is_official) {
    return { error: '只有官方帳號才能編輯文章' };
  }
  
  const username = profile?.username || user.id;

  if (article.author !== username && article.author !== user.id) return { error: 'Unauthorized' };

  const pollResult = normalizePollInput(poll, article.poll as Poll | null);
  if (pollResult.error) {
    return { error: pollResult.error };
  }

  const sanitizedHashtags = Array.isArray(hashtags)
    ? hashtags.filter((t): t is string => typeof t === 'string').map(t => t.trim()).filter(Boolean).slice(0, 20)
    : [];
  const resolvedImgs = imgs !== undefined ? resolveArticleImgs(imgs, trimmedContent) : undefined;

  const updatePayload: Partial<Article> = {
    title: trimmedTitle,
    content: trimmedContent,
    hashtags: sanitizedHashtags,
    async_debate,
    news_quote,
    ...(pollResult.poll !== undefined ? { poll: pollResult.poll } : {}),
    ...(resolvedImgs !== undefined ? { imgs: resolvedImgs } : {}),
  };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from('articles')
    .update(updatePayload)
    .eq('id', id);

  if (error) {
    console.error('Error editing article:', error);
    return { error: '編輯文章失敗，請稍後再試' };
  }

  revalidatePath('/forum');
  revalidatePath(`/forum/${id}`);
  return { success: true };
}

export async function getUserLikedArticles(identifiers: string[]): Promise<Article[]> {
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(identifiers) ? identifiers : [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );

  if (uniqueIds.length === 0) return [];

  try {
    const supabase = await createClient();
    const results = await Promise.all(
      uniqueIds.map((identifier) =>
        supabase
          .from('articles')
          .select('*')
          .eq('disabled', false)
          .contains('likes', [identifier])
          .order('date', { ascending: false })
          .limit(50)
      )
    );

    const mergedMap = new Map<string, Article>();
    for (const res of results) {
      if (res.error) {
        console.error('Error fetching liked articles:', res.error);
        continue;
      }
      for (const row of (res.data || []) as Article[]) {
        if (!mergedMap.has(row.id)) {
          mergedMap.set(row.id, row);
        }
      }
    }

    return Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  } catch (err) {
    console.error('getUserLikedArticles error:', err);
    return [];
  }
}

