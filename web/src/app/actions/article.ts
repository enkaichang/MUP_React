'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { Article, ArticleWithScore, Comment, CommentReply, Poll, NewsQuote, AsyncDebatePost } from '@/types/supabase'

interface ArticleTitleRow {
  id: string;
  title: string;
}

type AsyncDebatePostRow = Omit<AsyncDebatePost, 'author_profile' | 'replies'>;

const GRAVITY = 1.8;
const COMMENT_WEIGHT = 20;
const LIKE_WEIGHT = 10;
const BASE_SCORE = 20;

function calculateCommentCount(comments: Comment[]): number {
  if (!comments || !Array.isArray(comments)) return 0;
  let count = 0;
  for (const c of comments) {
    count += 1;
    if (c.replies && Array.isArray(c.replies)) {
      count += c.replies.length;
    }
  }
  return count;
}

function calculateScore(article: Article): number {
  if (article.disabled || article.isPlaceholder) {
    return -1;
  }

  const V = article.views || 0;
  const C = calculateCommentCount(article.comments || []);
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
      _comment_count: calculateCommentCount(a.comments || [])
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

  // Increment view
  await supabaseAdmin
    .from('articles')
    .update({ views: (article.views || 0) + 1 })
    .eq('id', id);

  return {
    ...article,
    views: (article.views || 0) + 1,
    _score: calculateScore(article),
    _comment_count: calculateCommentCount(article.comments || [])
  };
}

export async function likeArticle(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase
    .from('articles')
    .select('likes')
    .eq('id', id)
    .single();

  if (error || !data) return false;

  const currentLikes = Array.isArray(data.likes) ? data.likes : [];
  let newLikes = [...currentLikes];

  if (newLikes.includes(username)) {
    newLikes = newLikes.filter(uid => uid !== username);
  } else {
    newLikes.push(username);
  }

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin
    .from('articles')
    .update({ likes: newLikes })
    .eq('id', id);

  return !updateError;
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
    .select('comments')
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
  return !updateError;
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
  return !updateError;
}

export async function likeCommentAction(articleId: string, commentId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  let found = false;
  const newComments = currentComments.map(c => {
    if (c.id === commentId) {
      found = true;
      const likes = c.likes || [];
      if (likes.includes(username)) {
        return { ...c, likes: likes.filter(uid => uid !== username) };
      } else {
        return { ...c, likes: [...likes, username] };
      }
    }
    return c;
  });

  if (!found) return false;

  const supabaseAdmin = createAdminClient();
  const { error: updateError } = await supabaseAdmin.from('articles').update({ comments: newComments }).eq('id', articleId);
  return !updateError;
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

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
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
  const newComments = currentComments.map(c => {
    if (c.id === commentId) {
      found = true;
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

  return { success: true, id: newReply.id };
}

export async function createArticle(
  title: string,
  content: string,
  hashtags: string[],
  async_debate: { title: string; background: string; bg_image?: string } | null,
  news_quote: NewsQuote[]
) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (!trimmedTitle || trimmedTitle.length > 200) {
    return { error: '文章標題長度須介於 1 到 200 字之間' };
  }
  if (!trimmedContent || trimmedContent.length > 100000) {
    return { error: '文章內容不可為空或過長' };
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

  const newArticle = {
    id: crypto.randomUUID(),
    title: trimmedTitle,
    content: trimmedContent,
    hashtags: sanitizedHashtags,
    poll: null,
    async_debate,
    news_quote,
    author: username,
    date: new Date().toISOString(),
    imgs: [],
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

  return { success: true };
}

export async function getUserArticles(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('author', userId)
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

  // Fetch parent article titles
  const articleIds = Array.from(new Set(postRows.map((p) => p.article_id).filter(Boolean)));
  const { data: articles } = articleIds.length > 0
    ? await supabase
        .from('articles')
        .select('id, title')
        .in('id', articleIds)
    : { data: [] as ArticleTitleRow[] };

  const articleMap = new Map(((articles || []) as ArticleTitleRow[]).map((a) => [a.id, a.title]));

  return postRows.map((post) => ({
    ...post,
    article_title: articleMap.get(post.article_id) || '未知文章',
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
  news_quote: NewsQuote[]
) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (!trimmedTitle || trimmedTitle.length > 200) {
    return { error: '文章標題長度須介於 1 到 200 字之間' };
  }
  if (!trimmedContent || trimmedContent.length > 100000) {
    return { error: '文章內容不可為空或過長' };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: article, error: fetchError } = await supabase
    .from('articles')
    .select('author')
    .eq('id', id)
    .single();

  if (fetchError || !article) return { error: 'Article not found' };
  
  const { data: profile } = await supabase.from('users').select('username, is_official').eq('user_id', user.id).single();
  
  if (!profile?.is_official) {
    return { error: '只有官方帳號才能編輯文章' };
  }
  
  const username = profile?.username || user.id;

  if (article.author !== username && article.author !== user.id) return { error: 'Unauthorized' };

  const sanitizedHashtags = Array.isArray(hashtags)
    ? hashtags.filter((t): t is string => typeof t === 'string').map(t => t.trim()).filter(Boolean).slice(0, 20)
    : [];

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from('articles')
    .update({ title: trimmedTitle, content: trimmedContent, hashtags: sanitizedHashtags, async_debate, news_quote })
    .eq('id', id);

  if (error) {
    console.error('Error editing article:', error);
    return { error: '編輯文章失敗，請稍後再試' };
  }

  return { success: true };
}

