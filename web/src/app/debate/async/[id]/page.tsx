'use client';

import Link from 'next/link';
import { use, useState, useEffect } from 'react';
import {
  Users, Clock, CheckCircle2, ThumbsUp, MessageCircle,
  XCircle, Plus, X, Trash2
} from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { getArticle } from '@/app/actions/article';
import { getAsyncDebatePosts, createAsyncDebatePost, likeAsyncDebatePost, deleteAsyncDebatePost } from '@/app/actions/async_debate';
import { createClient } from '@/utils/supabase/client';
import { ArticleWithScore, AsyncDebatePost } from '@/types/supabase';

export default function AsyncDebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [article, setArticle] = useState<ArticleWithScore | null>(null);
  const [posts, setPosts] = useState<AsyncDebatePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newStance, setNewStance] = useState<'pro' | 'con' | 'neutral'>('pro');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // To fetch current user
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setCurrentUserId(data.user.id);
      }
    });
  }, []);

  const fetchData = async () => {
    const [fetchedArticle, fetchedPosts] = await Promise.all([
      getArticle(id),
      getAsyncDebatePosts(id)
    ]);
    setArticle(fetchedArticle);
    setPosts(fetchedPosts);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const handleCreatePost = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    setIsSubmitting(true);
    const res = await createAsyncDebatePost(id, newTitle, newContent, newStance, replyingTo);
    setIsSubmitting(false);
    if (res.success) {
      setIsModalOpen(false);
      setReplyingTo(null);
      setNewTitle('');
      setNewContent('');
      fetchData(); // refresh posts
    } else {
      alert('發布失敗: ' + res.error);
    }
  };

  const handleLike = async (postId: string) => {
    if (!currentUserId) {
      alert('請先登入');
      return;
    }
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
    await likeAsyncDebatePost(postId);
  };

  const handleDelete = async (postId: string) => {
    if (!confirm('確定要刪除這則論述嗎？')) return;
    const res = await deleteAsyncDebatePost(postId);
    if (res.success) {
      setPosts(prev => prev.filter(p => p.id !== postId));
    } else {
      alert('刪除失敗: ' + res.error);
    }
  };

  if (loading) {
    return <div className="flex-grow flex items-center justify-center py-32"><span className="material-symbols-outlined animate-spin text-4xl text-primary">progress_activity</span></div>;
  }

  if (!article || !article.async_debate) {
    return <div className="flex-grow flex items-center justify-center py-32 text-xl font-bold">找不到此議題，或該文章並未啟用非同步辯論。</div>;
  }

  const rootPosts = posts.filter(p => !p.parent_post_id);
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
      <div key={post.id} className="space-y-4">
        <article className={`bg-white border border-gray-200 rounded-[2rem] p-8 space-y-4 hover:border-${isPro ? 'success' : 'error'}/30 transition-colors group relative`}>
          {isAuthor && (
            <button
              onClick={() => handleDelete(post.id)}
              className="absolute top-6 right-6 text-gray-400 hover:text-error transition-colors"
              title="刪除"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm font-bold text-gray-500">
              {(post.author_profile?.display_name || post.author_profile?.username || 'U')[0].toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-bold">{post.author_profile?.display_name || post.author_profile?.username || '匿名用戶'}</p>
              <p className="text-[10px] text-muted-foreground">{new Date(post.created_at).toLocaleString()}</p>
            </div>
          </div>
          <h3 className={`text-xl font-semibold leading-snug group-hover:text-${isPro ? 'success' : 'error'} transition-colors`}>
            {post.title}
          </h3>
          <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
            {post.content}
          </p>
          <div className="pt-4 flex items-center justify-between border-t border-gray-200">
            <div className="flex gap-4">
              <button
                onClick={() => handleLike(post.id)}
                className={`flex items-center gap-1.5 text-xs font-bold transition-colors ${hasLiked ? (isPro ? 'text-success' : 'text-error') : 'text-muted-foreground hover:text-primary'}`}
              >
                <ThumbsUp className={`w-4 h-4 ${hasLiked ? 'fill-current' : ''}`} /> {(post.liked_by_users || []).length}
              </button>
              <button
                onClick={() => {
                  setReplyingTo(post.id);
                  setNewStance(post.stance);
                  setNewTitle(`回覆: ${post.title}`);
                  setIsModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> 回覆 ({postReplies.length})
              </button>
            </div>
            <Link href={`/forum/${article.id}`} className={`text-xs font-bold text-${isPro ? 'success' : 'error'}`}>檢視文章</Link>
          </div>
        </article>

        {/* Render Replies */}
        {postReplies.length > 0 && (
          <div className="pl-6 md:pl-10 space-y-4 border-l-2 border-gray-100 ml-4 mt-2">
            {postReplies.map(reply => {
              const isReplyAuthor = currentUserId === reply.user_id;
              const hasReplyLiked = currentUserId && (reply.liked_by_users || []).includes(currentUserId);
              return (
                <article key={reply.id} className={`bg-gray-50 border border-gray-100 rounded-2xl p-5 space-y-3 relative group`}>
                  {isReplyAuthor && (
                    <button
                      onClick={() => handleDelete(reply.id)}
                      className="absolute top-4 right-4 text-gray-400 hover:text-error transition-colors"
                      title="刪除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-500">
                      {(reply.author_profile?.display_name || reply.author_profile?.username || 'U')[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold">{reply.author_profile?.display_name || reply.author_profile?.username || '匿名用戶'}</p>
                      <p className="text-[10px] text-muted-foreground">{new Date(reply.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold">{reply.title}</h4>
                  <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
                    {reply.content}
                  </p>
                  <div className="pt-3 flex items-center justify-between border-t border-gray-200">
                    <button
                      onClick={() => handleLike(reply.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold transition-colors ${hasReplyLiked ? (isPro ? 'text-success' : 'text-error') : 'text-muted-foreground hover:text-primary'}`}
                    >
                      <ThumbsUp className={`w-3 h-3 ${hasReplyLiked ? 'fill-current' : ''}`} /> {(reply.liked_by_users || []).length}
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
    <div className="flex-grow w-full max-w-7xl mx-auto px-6 md:px-12 py-16 relative">
      <Link href="/debate" className="inline-block mb-8 text-sm font-bold text-muted-foreground hover:text-primary transition-colors">
        &larr; 返回大廳
      </Link>

      {/* Debate Hero Header */}
      <div className="mb-16">
        <div className="flex items-center gap-3 mb-6">
          <div className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded-full border border-primary/20">
            非同步辯論
          </div>
          <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em]">/ ASYNC SESSION</span>
        </div>

        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tighter leading-tight font-display mb-6">
          {article.async_debate.title}
        </h1>

        {article.async_debate.background && (
          <p className="text-lg text-muted-foreground mb-8 max-w-3xl leading-relaxed">
            {article.async_debate.background}
          </p>
        )}

        {/* Voting Progress Bar */}
        <div className="w-full h-12 bg-card-bg rounded-2xl border border-gray-200 overflow-hidden relative flex mb-6">
          <div className={`h-full bg-success/20 flex items-center px-6 transition-all duration-1000`} style={{ width: `${proPercent}%` }}>
            <span className="text-success font-bold">支持 ({proPercent}%)</span>
          </div>
          <div className={`h-full bg-error/20 flex items-center justify-end px-6 transition-all duration-1000`} style={{ width: `${conPercent}%` }}>
            <span className="text-error font-bold">反對 ({conPercent}%)</span>
          </div>
          <div className="absolute top-0 w-px h-full bg-border z-10 transition-all duration-1000" style={{ left: `${proPercent}%` }}></div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2"><Users className="text-primary w-4 h-4" /> {article.views} 位瀏覽者</span>
            <span className="flex items-center gap-2"><Clock className="text-primary w-4 h-4" /> 進行中</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setNewStance('pro'); setIsModalOpen(true); }}
              className="px-6 py-2 bg-success text-white rounded-full font-bold hover:scale-105 transition-transform"
            >
              撰寫支持論述
            </button>
            <button
              onClick={() => { setNewStance('con'); setIsModalOpen(true); }}
              className="px-6 py-2 bg-error text-white rounded-full font-bold hover:scale-105 transition-transform"
            >
              撰寫反對論述
            </button>
          </div>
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
      <div className="fixed bottom-8 right-8 z-[60] lg:hidden flex flex-col gap-3">
        <button
          onClick={() => { setNewStance('pro'); setIsModalOpen(true); }}
          className="w-14 h-14 bg-success text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all"
        >
          <ThumbsUp className="w-6 h-6" />
        </button>
        <button
          onClick={() => { setNewStance('con'); setIsModalOpen(true); }}
          className="w-14 h-14 bg-error text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all"
        >
          <XCircle className="w-6 h-6" />
        </button>
      </div>

      {/* Write Post Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[2rem] shadow-2xl max-w-2xl w-full p-8 border border-gray-200 relative animate-in fade-in zoom-in duration-300">
            <button
              onClick={() => {
                setIsModalOpen(false);
                setReplyingTo(null);
                setNewTitle('');
                setNewContent('');
              }}
              className="absolute top-6 right-6 text-gray-400 hover:text-gray-900 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="mb-8 text-center">
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full ${newStance === 'pro' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'} mb-4`}>
                {newStance === 'pro' ? <CheckCircle2 className="w-8 h-8" /> : <XCircle className="w-8 h-8" />}
              </div>
              <h3 className="text-2xl font-bold text-foreground font-display">
                {replyingTo ? '撰寫回覆' : `撰寫${newStance === 'pro' ? '支持' : '反對'}論述`}
              </h3>
              <p className="text-sm text-muted-foreground mt-2">分享你的觀點，讓更多人聽見你的聲音</p>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">貼文標題</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="一句話總結你的核心觀點..."
                  maxLength={100}
                  className="w-full px-4 py-3 text-sm rounded-xl border border-gray-200 bg-white text-foreground placeholder:text-gray-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">詳細內文</label>
                <textarea
                  rows={6}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="闡述你的論點、證據或邏輯推演..."
                  className="w-full px-4 py-3 text-sm rounded-xl border border-gray-200 bg-white text-foreground placeholder:text-gray-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none"
                ></textarea>
              </div>

              <PostingTermsNotice variant="compact" />

              <button
                onClick={handleCreatePost}
                disabled={isSubmitting || !newTitle.trim() || !newContent.trim()}
                className={`w-full py-4 ${newStance === 'pro' ? 'bg-success' : 'bg-error'} text-white rounded-full font-bold text-lg hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-xl">progress_activity</span>
                    發布中...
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
