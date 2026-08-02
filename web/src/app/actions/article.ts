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

export async function getArticles(board?: string): Promise<ArticleWithScore[]> {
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
    const targetTag = board.replace('版', '').trim();
    filtered = filtered.filter(a => {
      const tags = a.hashtags || [];
      return tags.some(tag => {
        const cleanTag = typeof tag === 'string' ? tag.replace('版', '').trim() : String(tag);
        return cleanTag === targetTag || tag === board;
      });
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

  const { data, error } = await supabase
    .from('articles')
    .select('likes')
    .eq('id', id)
    .single();

  if (error || !data) return false;

  const currentLikes = Array.isArray(data.likes) ? data.likes : [];
  let newLikes = [...currentLikes];

  if (newLikes.includes(user.id)) {
    newLikes = newLikes.filter(uid => uid !== user.id);
  } else {
    newLikes.push(user.id);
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

  const { data, error } = await supabase
    .from('articles')
    .select('comments')
    .eq('id', id)
    .single();

  if (error || !data) return false;

  const currentComments = Array.isArray(data.comments) ? (data.comments as Comment[]) : [];
  
  const newComment: Comment = {
    id: crypto.randomUUID(),
    user_id: user.id,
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

export async function createArticle(
  title: string,
  content: string,
  hashtags: string[],
  poll: Poll | null,
  news_quote: NewsQuote[]
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Not authenticated' };

  const newArticle = {
    title,
    content,
    hashtags,
    poll,
    news_quote,
    user_id: user.id,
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
    .select('user_id')
    .eq('id', id)
    .single();

  if (fetchError || !article) return { error: 'Article not found' };
  
  if (article.user_id !== user.id) return { error: 'Unauthorized' };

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
    .eq('user_id', userId)
    .eq('disabled', false)
    .order('date', { ascending: false });

  if (error || !data) return [];
  return data;
}
