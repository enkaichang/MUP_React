'use client';

import Link from 'next/link';
import { use, useState, useEffect, useCallback, useRef } from 'react';
import {
  Users, Clock, CheckCircle2, ThumbsUp, MessageCircle,
  XCircle, Plus, X, Trash2, Pencil, Loader2
} from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { getArticle } from '@/app/actions/article';
import {
  getAsyncDebatePosts,
  createAsyncDebatePost,
  updateAsyncDebatePost,
  likeAsyncDebatePost,
  deleteAsyncDebatePost,
} from '@/app/actions/async_debate';
import { createClient } from '@/utils/supabase/client';
import { ArticleWithScore, AsyncDebatePost } from '@/types/supabase';

export default function AsyncDebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [article, setArticle] = useState<ArticleWithScore | null>(null);
  const [posts, setPosts] = useState<AsyncDebatePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Modal & Sort State
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>('latest');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newStance, setNewStance] = useState<'pro' | 'con'>('pro');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const likingPostIdsRef = useRef<Set<string>>(new Set());
  const deletingPostIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // To fetch current user
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.getUser()
      .then(({ data }) => {
        if (!cancelled && data.user) {
          setCurrentUserId(data.user.id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [fetchedArticle, fetchedPosts] = await Promise.all([
        getArticle(id),
        getAsyncDebatePosts(id)
      ]);
      if (!isMountedRef.current) return;
      setArticle(fetchedArticle);
      setPosts(fetchedPosts);
    } catch (err) {
      console.error('Failed to fetch async debate:', err);
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const [fetchedArticle, fetchedPosts] = await Promise.all([
          getArticle(id),
          getAsyncDebatePosts(id)
        ]);
        if (!cancelled) {
          setArticle(fetchedArticle);
          setPosts(fetchedPosts);
        }
      } catch (err) {
        console.error('Failed to load async debate:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingPostId(null);
    setReplyingTo(null);
    setNewTitle('');
    setNewContent('');
  };

  const openCreateModal = (stance: 'pro' | 'con') => {
    setEditingPostId(null);
    setReplyingTo(null);
    setNewStance(stance);
    setNewTitle('');
    setNewContent('');
    setIsModalOpen(true);
  };

  const openReplyModal = (parentPost: AsyncDebatePost) => {
    setEditingPostId(null);
    setReplyingTo(parentPost.id);
    setNewStance(parentPost.stance === 'con' ? 'con' : 'pro');
    setNewTitle(`回覆: ${parentPost.title}`);
    setNewContent('');
    setIsModalOpen(true);
  };

  const openEditModal = (targetPost: AsyncDebatePost) => {
    setEditingPostId(targetPost.id);
    setReplyingTo(null);
    setNewTitle(targetPost.title);
    setNewContent(targetPost.content);
    setNewStance(targetPost.stance === 'con' ? 'con' : 'pro');
    setIsModalOpen(true);
  };

  const handleSubmitPost = async () => {
    if (!newTitle.trim() || !newContent.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (editingPostId) {
        const res = await updateAsyncDebatePost(editingPostId, newTitle, newContent, newStance);
        if (!isMountedRef.current) return;
        if (res.success && res.post) {
          const updated = res.post;
          setPosts(prev => prev.map(p => (
            p.id === editingPostId
              ? {
                  ...p,
                  title: updated.title,
                  content: updated.content,
                  stance: updated.stance,
                  updated_at: updated.updated_at,
                }
              : p
          )));
          closeModal();
        } else {
          alert('更新失敗: ' + (res.error || '請稍後再試'));
        }
        return;
      }

      const res = await createAsyncDebatePost(id, newTitle, newContent, newStance, replyingTo);
      if (!isMountedRef.current) return;
      if (res.success) {
        closeModal();
        await fetchData(); // refresh posts
      } else {
        alert('發布失敗: ' + (res.error || '請稍後再試'));
      }
    } catch {
      if (isMountedRef.current) {
        alert(editingPostId ? '更新失敗，請稍後再試' : '發布失敗，請稍後再試');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleLike = async (postId: string) => {
    if (!currentUserId) {
      alert('請先登入');
      return;
    }
    if (likingPostIdsRef.current.has(postId)) return;
    likingPostIdsRef.current.add(postId);

    const previousPost = posts.find((p) => p.id === postId);
    const previousLikes = previousPost?.liked_by_users ? [...previousPost.liked_by_users] : null;

    // Optimistic UI update
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const likes = p.liked_by_users || [];
        if (likes.includes(currentUserId)) {
          return { ...p, liked_by_users: likes.filter(uid => uid !== currentUserId) };
        } else {
          return { ...p, liked_by_users: [...likes, currentUserId] };
        }
      }
      return p;
    }));

    try {
      const res = await likeAsyncDebatePost(postId);
      if (!isMountedRef.current) return;
      if (res.success && Array.isArray(res.liked_by_users)) {
        setPosts(prev => prev.map(p => (p.id === postId ? { ...p, liked_by_users: res.liked_by_users! } : p)));
      } else if (res.error) {
        if (previousLikes !== null) {
          setPosts(prev => prev.map(p => (p.id === postId ? { ...p, liked_by_users: previousLikes } : p)));
        }
        alert('操作失敗: ' + res.error);
      }
    } catch {
      if (isMountedRef.current && previousLikes !== null) {
        setPosts(prev => prev.map(p => (p.id === postId ? { ...p, liked_by_users: previousLikes } : p)));
        alert('操作失敗，請稍後再試');
      }
    } finally {
      likingPostIdsRef.current.delete(postId);
    }
  };

  const handleDelete = async (postId: string) => {
    if (deletingPostIdsRef.current.has(postId)) return;
    if (!confirm('確定要刪除這則論述嗎？')) return;
    deletingPostIdsRef.current.add(postId);
    try {
      const res = await deleteAsyncDebatePost(postId);
      if (!isMountedRef.current) return;
      if (res.success) {
        setPosts(prev => prev.filter(p => p.id !== postId && p.parent_post_id !== postId));
      } else {
        alert('刪除失敗: ' + (res.error || '請稍後再試'));
      }
    } catch {
      if (isMountedRef.current) {
        alert('刪除失敗，請稍後再試');
      }
    } finally {
      deletingPostIdsRef.current.delete(postId);
    }
  };

  if (loading) {
    return <div className="flex-grow flex items-center justify-center py-32"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>;
  }

  if (!article || !article.async_debate) {
    return <div className="flex-grow flex items-center justify-center py-32 text-xl font-bold">找不到此議題，或該文章並未啟用非同步辯論。</div>;
  }

  const rootPosts = posts
    .filter(p => !p.parent_post_id)
    .sort((a, b) => {
      if (sortBy === 'popular') {
        const diff = (b.liked_by_users?.length || 0) - (a.liked_by_users?.length || 0);
        if (diff !== 0) return diff;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  const proPosts = rootPosts.filter(p => p.stance === 'pro');
  const conPosts = rootPosts.filter(p => p.stance === 'con');

  // Calculate percentages based on post count (simplistic approach for demo)
  const totalStancePosts = proPosts.length + conPosts.length;
  const proPercent = totalStancePosts > 0 ? Math.round((proPosts.length / totalStancePosts) * 100) : 50;
  const conPercent = totalStancePosts > 0 ? 100 - proPercent : 50;

  const renderPost = (post: AsyncDebatePost) => {
    const isPro = post.stance === 'pro';
    const isAuthor = currentUserId === post.user_id;
    const hasLiked = currentUserId && (post.liked_by_users || []).includes(currentUserId);
    const postReplies = posts.filter(p => p.parent_post_id === post.id).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    return (
      <div key={post.id} className="space-y-4 min-w-0">
        <article className={`bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2rem] p-5 sm:p-8 space-y-4 ${isPro ? 'hover:border-success/30' : 'hover:border-error/30'} transition-colors group relative min-w-0`}>
          {isAuthor && (
            <div className="absolute top-3 right-3 sm:top-5 sm:right-5 flex items-center gap-1">
              <button
                onClick={() => openEditModal(post)}
                aria-label="編輯論述"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-primary transition-colors rounded-full"
                title="編輯"
              >
                <Pencil className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                onClick={() => handleDelete(post.id)}
                aria-label="刪除論述"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-error transition-colors rounded-full"
                title="刪除"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          )}
          <div className="flex items-center gap-3 pr-24 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm font-bold text-gray-500 shrink-0">
              {(post.author_profile?.display_name || post.author_profile?.username || 'U')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{post.author_profile?.display_name || post.author_profile?.username || '匿名用戶'}</p>
              <p className="text-[10px] text-muted-foreground">{new Date(post.created_at).toLocaleString()}</p>
            </div>
          </div>
          <h3 className={`text-xl font-semibold leading-snug break-words ${isPro ? 'group-hover:text-success' : 'group-hover:text-error'} transition-colors`}>
            {post.title}
          </h3>
          <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap break-words">
            {post.content}
          </p>
          <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200">
            <div className="flex gap-2 sm:gap-4">
              <button
                onClick={() => handleLike(post.id)}
                className={`flex items-center gap-1.5 text-xs font-bold min-h-[44px] px-2 -ml-2 transition-colors ${hasLiked ? (isPro ? 'text-success' : 'text-error') : 'text-muted-foreground hover:text-primary'}`}
              >
                <ThumbsUp className={`w-4 h-4 ${hasLiked ? 'fill-current' : ''}`} /> {(post.liked_by_users || []).length}
              </button>
              <button
                onClick={() => openReplyModal(post)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary min-h-[44px] px-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> 回覆 ({postReplies.length})
              </button>
            </div>
            <Link href={`/forum/${article.id}`} className={`text-xs font-bold min-h-[44px] inline-flex items-center px-1 ${isPro ? 'text-success' : 'text-error'}`}>檢視文章</Link>
          </div>
        </article>

        {/* Render Replies */}
        {postReplies.length > 0 && (
          <div className="pl-3 ml-2 sm:pl-6 md:pl-10 sm:ml-4 space-y-4 border-l-2 border-gray-100 mt-2">
            {postReplies.map(reply => {
              const isReplyPro = reply.stance === 'pro';
              const isReplyAuthor = currentUserId === reply.user_id;
              const hasReplyLiked = currentUserId && (reply.liked_by_users || []).includes(currentUserId);
              return (
                <article key={reply.id} className={`bg-gray-50 dark:bg-[#161616] border border-gray-100 dark:border-gray-800 rounded-2xl p-4 sm:p-5 space-y-3 relative group min-w-0`}>
                  {isReplyAuthor && (
                    <div className="absolute top-2 right-2 sm:top-3 sm:right-3 flex items-center gap-0.5">
                      <button
                        onClick={() => openEditModal(reply)}
                        aria-label="編輯回覆"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-primary transition-colors rounded-full"
                        title="編輯"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(reply.id)}
                        aria-label="刪除回覆"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-error transition-colors rounded-full"
                        title="刪除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2 pr-24 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-500 shrink-0">
                      {(reply.author_profile?.display_name || reply.author_profile?.username || 'U')[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold truncate">{reply.author_profile?.display_name || reply.author_profile?.username || '匿名用戶'}</p>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${isReplyPro ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                          {isReplyPro ? '支持' : '反對'}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">{new Date(reply.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold break-words">{reply.title}</h4>
                  <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap break-words">
                    {reply.content}
                  </p>
                  <div className="pt-2 flex items-center justify-between border-t border-gray-200">
                    <button
                      onClick={() => handleLike(reply.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold min-h-[44px] px-2 -ml-2 transition-colors ${hasReplyLiked ? (isReplyPro ? 'text-success' : 'text-error') : 'text-muted-foreground hover:text-primary'}`}
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${hasReplyLiked ? 'fill-current' : ''}`} /> {(reply.liked_by_users || []).length}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pt-8 pb-32 lg:py-16 relative">
      <Link href="/debate" className="inline-flex items-center min-h-[44px] mb-6 text-sm font-bold text-muted-foreground hover:text-primary transition-colors">
        &larr; 返回大廳
      </Link>

      {/* Debate Hero Header */}
      <div className="mb-12 md:mb-16">
        <div className="flex items-center gap-3 mb-4 sm:mb-6">
          <div className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded-full border border-primary/20">
            非同步辯論
          </div>
          <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em]">/ ASYNC SESSION</span>
        </div>

        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tighter leading-tight font-display mb-4 sm:mb-6 break-words">
          {article.async_debate.title}
        </h1>

        {article.async_debate.background && (
          <p className="text-base sm:text-lg text-muted-foreground mb-8 max-w-3xl leading-relaxed break-words">
            {article.async_debate.background}
          </p>
        )}

        {/* Voting Progress Bar */}
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs sm:text-sm font-bold mb-2 gap-2">
            <span className="text-success whitespace-nowrap">支持 ({proPercent}%)</span>
            <span className="text-error whitespace-nowrap">反對 ({conPercent}%)</span>
          </div>
          <div className="w-full h-5 sm:h-10 bg-muted rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden relative flex">
            <div className="h-full bg-success/20 flex items-center px-2 sm:px-4 transition-all duration-1000 overflow-hidden" style={{ width: `${proPercent}%` }}>
              {proPercent >= 22 && (
                <span className="hidden sm:inline text-success text-xs font-bold whitespace-nowrap">支持 ({proPercent}%)</span>
              )}
            </div>
            <div className="h-full bg-error/20 flex items-center justify-end px-2 sm:px-4 transition-all duration-1000 overflow-hidden" style={{ width: `${conPercent}%` }}>
              {conPercent >= 22 && (
                <span className="hidden sm:inline text-error text-xs font-bold whitespace-nowrap">反對 ({conPercent}%)</span>
              )}
            </div>
            <div className="absolute top-0 w-px h-full bg-border z-10 transition-all duration-1000" style={{ left: `${proPercent}%` }}></div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
            <span className="flex items-center gap-2"><Users className="text-primary w-4 h-4 shrink-0" /> {article.views} 位瀏覽者</span>
            <span className="flex items-center gap-2"><Clock className="text-primary w-4 h-4 shrink-0" /> 進行中</span>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <button
              onClick={() => openCreateModal('pro')}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 sm:px-6 py-2.5 bg-success text-white rounded-full font-bold hover:scale-105 transition-transform whitespace-nowrap"
            >
              撰寫支持論述
            </button>
            <button
              onClick={() => openCreateModal('con')}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 sm:px-6 py-2.5 bg-error text-white rounded-full font-bold hover:scale-105 transition-transform whitespace-nowrap"
            >
              撰寫反對論述
            </button>
          </div>
        </div>
      </div>

      {/* Sort Toggle */}
      <div className="flex items-center justify-end mb-6">
        <div className="inline-flex items-center gap-1 p-1 bg-muted rounded-full border border-gray-200 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setSortBy('latest')}
            className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
              sortBy === 'latest'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            最新
          </button>
          <button
            type="button"
            onClick={() => setSortBy('popular')}
            className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
              sortBy === 'popular'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            最熱門
          </button>
        </div>
      </div>

      {/* Debate Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Pro Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-2xl font-bold font-display flex items-center gap-2">
              <CheckCircle2 className="text-success w-6 h-6" />
              支持觀點
            </h2>
            <span className="text-xs text-muted-foreground font-medium">{proPosts.length} 則論述</span>
          </div>

          {proPosts.length === 0 ? (
            <div className="bg-gray-50 border border-dashed border-gray-300 rounded-[2rem] p-12 text-center text-muted-foreground">
              尚無支持觀點，來成為第一個發聲的人吧！
            </div>
          ) : (
            proPosts.map(renderPost)
          )}
        </section>

        {/* Con Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-2xl font-bold font-display flex items-center gap-2">
              <XCircle className="text-error w-6 h-6" />
              反對觀點
            </h2>
            <span className="text-xs text-muted-foreground font-medium">{conPosts.length} 則論述</span>
          </div>

          {conPosts.length === 0 ? (
            <div className="bg-gray-50 border border-dashed border-gray-300 rounded-[2rem] p-12 text-center text-muted-foreground">
              尚無反對觀點，來成為第一個發聲的人吧！
            </div>
          ) : (
            conPosts.map(renderPost)
          )}
        </section>
      </div>

      {/* Floating Action Button for Mobile */}
      <div className="fixed bottom-6 right-5 z-[60] lg:hidden flex flex-col gap-3">
        <button
          onClick={() => openCreateModal('pro')}
          aria-label="撰寫支持論述"
          className="w-14 h-14 bg-success text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all"
        >
          <ThumbsUp className="w-6 h-6" />
        </button>
        <button
          onClick={() => openCreateModal('con')}
          aria-label="撰寫反對論述"
          className="w-14 h-14 bg-error text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all"
        >
          <XCircle className="w-6 h-6" />
        </button>
      </div>

      {/* Write / Edit Post Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[2rem] shadow-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 border border-gray-200 relative animate-in fade-in zoom-in duration-300">
            <button
              onClick={closeModal}
              aria-label="關閉撰寫視窗"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="mb-6 sm:mb-8 text-center">
              <div className={`inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full ${newStance === 'pro' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'} mb-3 sm:mb-4`}>
                {newStance === 'pro' ? <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" /> : <XCircle className="w-7 h-7 sm:w-8 sm:h-8" />}
              </div>
              <h3 className="text-2xl font-bold text-foreground font-display">
                {editingPostId ? '編輯論述' : replyingTo ? '撰寫回覆' : `撰寫${newStance === 'pro' ? '支持' : '反對'}論述`}
              </h3>
              <p className="text-sm text-muted-foreground mt-2">分享你的觀點，讓更多人聽見你的聲音</p>
            </div>

            <div className="space-y-5 sm:space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">立場選擇</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNewStance('pro')}
                    className={`min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                      newStance === 'pro'
                        ? 'border-success bg-success text-white'
                        : 'border-gray-200 dark:border-gray-700 text-muted-foreground hover:border-success/50'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    支持（正方）
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStance('con')}
                    className={`min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                      newStance === 'con'
                        ? 'border-error bg-error text-white'
                        : 'border-gray-200 dark:border-gray-700 text-muted-foreground hover:border-error/50'
                    }`}
                  >
                    <XCircle className="w-4 h-4" />
                    反對（反方）
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">貼文標題</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="一句話總結你的核心觀點..."
                  maxLength={100}
                  className="w-full px-4 py-3 text-base sm:text-sm rounded-xl border border-gray-200 bg-white text-foreground placeholder:text-gray-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">詳細內文</label>
                <textarea
                  rows={6}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="闡述你的論點、證據或邏輯推演..."
                  className="w-full px-4 py-3 text-base sm:text-sm rounded-xl border border-gray-200 bg-white text-foreground placeholder:text-gray-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none"
                ></textarea>
              </div>

              <PostingTermsNotice variant="compact" />

              <button
                onClick={handleSubmitPost}
                disabled={isSubmitting || !newTitle.trim() || !newContent.trim()}
                className={`w-full py-4 ${newStance === 'pro' ? 'bg-success' : 'bg-error'} text-white rounded-full font-bold text-lg hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {editingPostId ? '儲存中...' : '發布中...'}
                  </>
                ) : editingPostId ? (
                  <>
                    <Pencil className="w-5 h-5" />
                    儲存變更
                  </>
                ) : (
                  <>
                    <Plus className="w-5 h-5" />
                    發布論述
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
