'use server'

import { createClient } from '@/utils/supabase/server'
import { Article, ArticleWithScore, Comment, Database, Poll, NewsQuote } from '@/types/supabase'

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

  const { data: articles, error } = await supabase
    .from('articles')
    .select('*');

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

  if (search) {
    const keyword = search.toLowerCase();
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    return null;
  }

  const article = data as Article;
  // Increment view
  await supabase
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

  const { error: updateError } = await supabase
    .from('articles')
    .update({ likes: newLikes as any })
    .eq('id', id);

  return !updateError;
}

export async function addComment(id: string, text: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase
    .from('articles')
    .select('comments')
    .eq('id', id)
    .single();

  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  
  const newComment: Comment = {
    id: crypto.randomUUID().substring(0, 12),
    author: username,
    text,
    date: new Date().toISOString(),
    likes: [],
    replies: []
  };

  const newComments = [...currentComments, newComment];

  const { error: updateError } = await supabase
    .from('articles')
    .update({ comments: newComments as any })
    .eq('id', id);

  return !updateError;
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

  const { error: updateError } = await supabase.from('articles').update({ comments: newComments as any }).eq('id', articleId);
  return !updateError;
}

export async function editCommentAction(articleId: string, commentId: string, newText: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  const newComments = currentComments.map(c => {
    if (c.id === commentId && c.author === username) {
      return { ...c, text: newText };
    }
    return c;
  });

  const { error: updateError } = await supabase.from('articles').update({ comments: newComments as any }).eq('id', articleId);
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

  const { error: updateError } = await supabase.from('articles').update({ comments: newComments as any }).eq('id', articleId);
  return !updateError;
}

export async function addReplyAction(articleId: string, commentId: string, text: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase.from('users').select('username').eq('user_id', user.id).single();
  const username = profile?.username || user.id;

  const { data, error } = await supabase.from('articles').select('comments').eq('id', articleId).single();
  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  const newReply = {
    id: crypto.randomUUID().substring(0, 12),
    author: username,
    text,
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

  if (!found) return false;

  const { error: updateError } = await supabase.from('articles').update({ comments: newComments as any }).eq('id', articleId);
  return !updateError;
}

export async function createArticle(
  title: string,
  content: string,
  hashtags: string[],
  async_debate: { title: string; background: string; bg_image?: string } | null,
  news_quote: NewsQuote[]
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const { data: profile } = await supabase.from('users').select('username, is_official').eq('user_id', user.id).single();
  
  if (!profile?.is_official) {
    return { error: '只有官方帳號才能發文' };
  }
  
  const username = profile?.username || user.id;

  const newArticle = {
    id: crypto.randomUUID(),
    title,
    content,
    hashtags,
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

  const { data, error } = await supabase
    .from('articles')
    .insert(newArticle)
    .select()
    .single();

  if (error) return { error: error.message };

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

  const { error } = await supabase
    .from('articles')
    .update({ disabled: true })
    .eq('id', id);

  if (error) return { error: error.message };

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

  // Get user_id from username
  const { data: profile } = await supabase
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

  // Fetch parent article titles
  const articleIds = Array.from(new Set(data.map((p: any) => p.article_id)));
  const { data: articles } = await supabase
    .from('articles')
    .select('id, title')
    .in('id', articleIds);

  const articleMap = new Map((articles || []).map((a: any) => [a.id, a.title]));

  return data.map((post: any) => ({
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

  let isRemoving = false;
  
  const newOptions = poll.options.map(opt => {
    const votes = Array.isArray(opt.votes) ? opt.votes : [];
    if (opt.id === optionId) {
      if (votes.includes(username)) {
        // Toggle off
        isRemoving = true;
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

  const { error: updateError } = await supabase
    .from('articles')
    .update({ poll: newPoll as any })
    .eq('id', articleId);

  if (updateError) return { success: false, message: updateError.message };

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

  const { error } = await supabase
    .from('articles')
    .update({ title, content, hashtags, async_debate: async_debate as any, news_quote: news_quote as any })
    .eq('id', id);

  if (error) return { error: error.message };

  return { success: true };
}

