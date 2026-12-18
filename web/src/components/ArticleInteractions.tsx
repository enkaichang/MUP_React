'use client';

import { useEffect, useRef, useState } from 'react';
import { ThumbsUp, MessageSquare, Send, Edit2, Trash2, Reply, Heart } from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import {
  incrementArticleViews,
  likeArticle,
  addComment,
  deleteCommentAction,
  editCommentAction,
  likeCommentAction,
  addReplyAction,
  likeReplyAction,
  editReplyAction,
  deleteReplyAction,
} from '@/app/actions/article';
import { countArticleComments } from '@/utils/articleStats';
import { Comment, CommentReply } from '@/types/supabase';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';

interface Props {
  articleId: string;
  initialLikesCount: number;
  initialIsLiked?: boolean;
  initialComments: Comment[];
  userMap?: Record<string, string>;
  currentUserId?: string;
}

function formatRelativeDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '未知時間';
    return formatDistanceToNow(d, { addSuffix: true, locale: zhTW });
  } catch {
    return '未知時間';
  }
}

export function ArticleInteractions({
  articleId,
  initialLikesCount,
  initialIsLiked = false,
  initialComments,
  userMap = {},
  currentUserId,
}: Props) {
  const [likes, setLikes] = useState(initialLikesCount);
  const [isLiked, setIsLiked] = useState(initialIsLiked);
  const [isLiking, setIsLiking] = useState(false);
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [likingCommentIds, setLikingCommentIds] = useState<Record<string, boolean>>({});
  
  const [replyingCommentId, setReplyingCommentId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [isReplying, setIsReplying] = useState(false);

  const [editingReplyKey, setEditingReplyKey] = useState<string | null>(null);
  const [editReplyContent, setEditReplyContent] = useState('');
  const [isSavingReplyEdit, setIsSavingReplyEdit] = useState(false);
  const [deletingReplyKeys, setDeletingReplyKeys] = useState<Record<string, boolean>>({});
  const [likingReplyKeys, setLikingReplyKeys] = useState<Record<string, boolean>>({});

  const hasIncrementedViewsRef = useRef<string | null>(null);

  useEffect(() => {
    if (hasIncrementedViewsRef.current === articleId) return;
    hasIncrementedViewsRef.current = articleId;
    incrementArticleViews(articleId).catch(() => {});
  }, [articleId]);

  const totalCommentCount = countArticleComments(comments);

  const handleLike = async () => {
    if (isLiking) return;
    if (!currentUserId) {
      alert('請先登入');
      return;
    }

    const wasLiked = isLiked;
    setIsLiking(true);
    setIsLiked(!wasLiked);
    setLikes(prev => (wasLiked ? Math.max(0, prev - 1) : prev + 1));

    try {
      const success = await likeArticle(articleId);
      if (!success) {
        setIsLiked(wasLiked);
        setLikes(prev => (wasLiked ? prev + 1 : Math.max(0, prev - 1)));
        alert('按讚失敗或尚未登入');
      }
    } catch {
      setIsLiked(wasLiked);
      setLikes(prev => (wasLiked ? prev + 1 : Math.max(0, prev - 1)));
      alert('按讚失敗，請稍後再試');
    } finally {
      setIsLiking(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newComment.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const rawRes: boolean | { success: boolean; id?: string; error?: string } = await addComment(articleId, trimmed);
      const res = typeof rawRes === 'boolean' ? { success: rawRes } : rawRes;
      if (res.success) {
        setComments(prev => [...prev, {
          id: res.id || Date.now().toString(),
          author: currentUserId || 'me',
          text: trimmed,
          date: new Date().toISOString(),
          likes: [],
          replies: []
        }]);
        setNewComment('');
      } else {
        alert(res.error || '留言失敗或尚未登入');
      }
    } catch {
      alert('留言失敗，請稍後再試');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (deletingCommentId === commentId) return;
    if (!confirm('確定要刪除這則留言嗎？')) return;

    setDeletingCommentId(commentId);
    try {
      const success = await deleteCommentAction(articleId, commentId);
      if (success) {
        setComments(prev => prev.filter(c => c.id !== commentId));
      } else {
        alert('刪除失敗');
      }
    } catch {
      alert('刪除失敗，請稍後再試');
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleEditComment = async (commentId: string) => {
    const trimmed = editContent.trim();
    if (!trimmed || isSavingEdit) return;

    setIsSavingEdit(true);
    try {
      const success = await editCommentAction(articleId, commentId, trimmed);
      if (success) {
        setComments(prev => prev.map(c => c.id === commentId ? { ...c, text: trimmed } : c));
        setEditingCommentId(null);
      } else {
        alert('編輯失敗');
      }
    } catch {
      alert('編輯失敗，請稍後再試');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleLikeComment = async (commentId: string) => {
    if (!currentUserId) {
      alert('請先登入');
      return;
    }
    if (likingCommentIds[commentId]) return;

    setLikingCommentIds(prev => ({ ...prev, [commentId]: true }));
    try {
      const success = await likeCommentAction(articleId, commentId);
      if (success) {
        setComments(prev => prev.map(c => {
          if (c.id === commentId) {
            const commentLikes = c.likes || [];
            if (commentLikes.includes(currentUserId)) {
              return { ...c, likes: commentLikes.filter(id => id !== currentUserId) };
            } else {
              return { ...c, likes: [...commentLikes, currentUserId] };
            }
          }
          return c;
        }));
      } else {
        alert('操作失敗，請稍後再試');
      }
    } catch {
      alert('操作失敗，請稍後再試');
    } finally {
      setLikingCommentIds(prev => {
        const next = { ...prev };
        delete next[commentId];
        return next;
      });
    }
  };

  const handleReplySubmit = async (commentId: string) => {
    const trimmed = replyContent.trim();
    if (!trimmed || isReplying) return;

    setIsReplying(true);
    try {
      const rawRes: boolean | { success: boolean; id?: string; error?: string } = await addReplyAction(articleId, commentId, trimmed);
      const res = typeof rawRes === 'boolean' ? { success: rawRes } : rawRes;
      if (res.success) {
        const newReply: CommentReply = {
          id: res.id || Date.now().toString(),
          author: currentUserId || 'me',
          text: trimmed,
          date: new Date().toISOString(),
          likes: []
        };
        setComments(prev => prev.map(c => {
          if (c.id === commentId) {
            return { ...c, replies: [...(c.replies || []), newReply] };
          }
          return c;
        }));
        setReplyingCommentId(null);
        setReplyContent('');
      } else {
        alert(res.error || '回覆失敗');
      }
    } catch {
      alert('回覆失敗，請稍後再試');
    } finally {
      setIsReplying(false);
    }
  };

  const handleLikeReply = async (commentId: string, replyId: string) => {
    if (!currentUserId) {
      alert('請先登入');
      return;
    }
    const key = `${commentId}:${replyId}`;
    if (likingReplyKeys[key]) return;

    setLikingReplyKeys(prev => ({ ...prev, [key]: true }));
    try {
      const success = await likeReplyAction(articleId, commentId, replyId);
      if (success) {
        setComments(prev => prev.map(c => {
          if (c.id !== commentId) return c;
          return {
            ...c,
            replies: (c.replies || []).map(r => {
              if (r.id !== replyId) return r;
              const rLikes = r.likes || [];
              if (rLikes.includes(currentUserId)) {
                return { ...r, likes: rLikes.filter(id => id !== currentUserId) };
              }
              return { ...r, likes: [...rLikes, currentUserId] };
            }),
          };
        }));
      } else {
        alert('操作失敗，請稍後再試');
      }
    } catch {
      alert('操作失敗，請稍後再試');
    } finally {
      setLikingReplyKeys(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleEditReply = async (commentId: string, replyId: string) => {
    const trimmed = editReplyContent.trim();
    if (!trimmed || isSavingReplyEdit) return;

    setIsSavingReplyEdit(true);
    try {
      const success = await editReplyAction(articleId, commentId, replyId, trimmed);
      if (success) {
        setComments(prev => prev.map(c => {
          if (c.id !== commentId) return c;
          return {
            ...c,
            replies: (c.replies || []).map(r => (r.id === replyId ? { ...r, text: trimmed } : r)),
          };
        }));
        setEditingReplyKey(null);
      } else {
        alert('編輯失敗');
      }
    } catch {
      alert('編輯失敗，請稍後再試');
    } finally {
      setIsSavingReplyEdit(false);
    }
  };

  const handleDeleteReply = async (commentId: string, replyId: string) => {
    const key = `${commentId}:${replyId}`;
    if (deletingReplyKeys[key]) return;
    if (!confirm('確定要刪除這則回覆嗎？')) return;

    setDeletingReplyKeys(prev => ({ ...prev, [key]: true }));
    try {
      const success = await deleteReplyAction(articleId, commentId, replyId);
      if (success) {
        setComments(prev => prev.map(c => {
          if (c.id !== commentId) return c;
          return {
            ...c,
            replies: (c.replies || []).filter(r => r.id !== replyId),
          };
        }));
      } else {
        alert('刪除失敗');
      }
    } catch {
      alert('刪除失敗，請稍後再試');
    } finally {
      setDeletingReplyKeys(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <div className="mt-8">
      <div className="flex items-center gap-4 mb-12">
        <button 
          type="button"
          onClick={handleLike}
          disabled={isLiking}
          aria-pressed={isLiked}
          aria-label={`為文章按讚（目前 ${likes} 讚）`}
          className={`group flex items-center gap-3 px-6 py-3 rounded-full border transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
            isLiked
              ? 'bg-primary text-white dark:text-slate-950 border-primary shadow-md shadow-primary/20'
              : 'bg-primary/5 hover:bg-primary/10 border-primary/20 hover:border-primary/30 text-primary'
          }`}
        >
          <ThumbsUp className={`w-5 h-5 group-hover:scale-110 transition-transform ${isLiked ? 'fill-current' : ''}`} />
          <span className="font-bold">{likes}</span>
        </button>
        <div className="flex items-center gap-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-6 py-3 rounded-full">
          <MessageSquare className="w-5 h-5 text-muted-foreground" />
          <span className="font-bold text-muted-foreground">{totalCommentCount}</span>
        </div>
      </div>

      <div className="mb-12">
        <div className="flex items-center gap-3 mb-6">
           <div className="w-2 h-2 rounded-full bg-primary"></div>
           <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 發表留言</span>
        </div>
        <form onSubmit={handleCommentSubmit} className="relative">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="分享您的觀點..."
            aria-label="發表留言"
            className="w-full bg-gray-50 dark:bg-[#161616] border border-gray-200 dark:border-gray-800 rounded-3xl py-4 pl-6 pr-16 sm:pr-32 focus:outline-none focus:border-primary focus:bg-white dark:focus:bg-[#111111] transition-all text-base sm:text-sm text-foreground shadow-sm focus:shadow-md"
            disabled={isSubmitting}
          />
          <button 
            type="submit"
            disabled={isSubmitting || !newComment.trim()}
            aria-label="送出留言"
            className="absolute right-2 top-2 bottom-2 bg-primary text-white dark:text-slate-950 min-w-[44px] px-3.5 sm:px-6 rounded-full hover:bg-primary/90 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-bold uppercase tracking-widest text-[10px] transition-all"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">送出</span>
          </button>
        </form>
        <PostingTermsNotice variant="compact" className="mt-3" />
      </div>

      <div className="space-y-6">
        <div className="flex justify-between items-end mb-8 border-b border-gray-100 dark:border-gray-800 pb-4">
            <h2 className="text-[10px] font-bold tracking-[0.4em] uppercase text-primary">參與討論</h2>
            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest">{totalCommentCount} 則留言</span>
        </div>
        
        {comments.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 dark:bg-[#111111] rounded-3xl border border-gray-100 dark:border-gray-800 border-dashed">
            <p className="text-muted-foreground font-medium text-sm">目前還沒有留言，來搶頭香吧！</p>
          </div>
        ) : (
          <div className="space-y-6">
            {comments.map((comment, idx) => (
              <div key={comment.id || idx} className="bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl hover:shadow-md transition-shadow">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                  <span className="font-bold text-foreground text-sm tracking-wide min-w-0 break-words">
                    {userMap[comment.author] || comment.author || '匿名使用者'}
                  </span>
                  <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                    {currentUserId === comment.author && (
                      <>
                        <button type="button" onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditContent(comment.text);
                        }} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="編輯留言">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" disabled={deletingCommentId === comment.id} onClick={() => handleDeleteComment(comment.id)} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-error hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50" aria-label="刪除留言">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <span suppressHydrationWarning className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full whitespace-nowrap shrink-0">
                      {formatRelativeDate(comment.date)}
                    </span>
                  </div>
                </div>

                {editingCommentId === comment.id ? (
                  <div className="mb-4">
                    <textarea 
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                      aria-label="編輯留言內容"
                      className="w-full bg-gray-50 dark:bg-[#161616] border border-gray-200 dark:border-gray-800 rounded-xl p-3 focus:outline-none focus:border-primary text-base sm:text-sm mb-2 text-foreground"
                      rows={3}
                    />
                    <div className="flex gap-2 justify-end">
                      <button type="button" disabled={isSavingEdit} onClick={() => setEditingCommentId(null)} className="px-4 py-2 min-h-[44px] rounded-full text-xs font-bold text-muted-foreground bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-50">取消</button>
                      <button type="button" disabled={isSavingEdit || !editContent.trim()} onClick={() => handleEditComment(comment.id)} className="px-4 py-2 min-h-[44px] rounded-full text-xs font-bold text-white dark:text-slate-950 bg-primary hover:bg-primary/90 disabled:opacity-50">{isSavingEdit ? '儲存中...' : '儲存'}</button>
                    </div>
                  </div>
                ) : (
                  <p className="text-foreground/80 leading-relaxed font-medium mb-4 break-words [overflow-wrap:anywhere]">{comment.text}</p>
                )}

                <div className="flex items-center gap-2 border-t border-gray-100 dark:border-gray-800 pt-2">
                  <button type="button" disabled={Boolean(likingCommentIds[comment.id])} onClick={() => handleLikeComment(comment.id)} aria-label={`為留言按讚（目前 ${comment.likes?.length || 0} 讚）`} className={`min-h-[44px] px-3 -ml-2 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${comment.likes?.includes(currentUserId || '') ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}>
                    <Heart className="w-4 h-4 shrink-0" fill={comment.likes?.includes(currentUserId || '') ? "currentColor" : "none"} />
                    <span>{comment.likes?.length || 0}</span>
                  </button>
                  <button type="button" onClick={() => {
                    setReplyingCommentId(comment.id);
                    setReplyContent('');
                  }} className="min-h-[44px] px-3 rounded-full flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-primary transition-colors">
                    <Reply className="w-4 h-4 shrink-0" />
                    <span>回覆</span>
                  </button>
                </div>

                {replyingCommentId === comment.id && (
                  <div className="mt-4 pl-3 sm:pl-4 border-l-2 border-primary/20">
                    <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                      <input 
                        type="text"
                        value={replyContent}
                        onChange={e => setReplyContent(e.target.value)}
                        placeholder="撰寫回覆..."
                        aria-label="撰寫回覆"
                        className="flex-1 min-w-0 bg-gray-50 dark:bg-[#161616] border border-gray-200 dark:border-gray-800 rounded-full px-4 py-2.5 min-h-[44px] text-base sm:text-sm focus:outline-none focus:border-primary text-foreground"
                      />
                      <div className="flex gap-2 shrink-0">
                        <button type="button" disabled={isReplying || !replyContent.trim()} onClick={() => handleReplySubmit(comment.id)} className="shrink-0 min-h-[44px] bg-primary text-white dark:text-slate-950 px-4 rounded-full text-xs font-bold hover:bg-primary/90 disabled:opacity-50">{isReplying ? '送出中...' : '送出'}</button>
                        <button type="button" disabled={isReplying} onClick={() => setReplyingCommentId(null)} className="shrink-0 min-h-[44px] text-muted-foreground px-3 rounded-full text-xs font-bold hover:text-foreground disabled:opacity-50">取消</button>
                      </div>
                    </div>
                  </div>
                )}

                {comment.replies && comment.replies.length > 0 && (
                  <div className="mt-4 space-y-3 pl-3 sm:pl-4 border-l-2 border-gray-100 dark:border-gray-800">
                    {comment.replies.map(reply => {
                      const replyKey = `${comment.id}:${reply.id}`;
                      const isReplyLiked = Boolean(reply.likes?.includes(currentUserId || ''));
                      return (
                      <div key={reply.id} className="bg-gray-50/50 dark:bg-gray-800/50 p-4 rounded-2xl">
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                          <span className="font-bold text-foreground text-xs min-w-0 break-words">{userMap[reply.author] || reply.author || '匿名使用者'}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            {currentUserId === reply.author && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingReplyKey(replyKey);
                                    setEditReplyContent(reply.text);
                                  }}
                                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                  aria-label="編輯回覆"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(deletingReplyKeys[replyKey])}
                                  onClick={() => handleDeleteReply(comment.id, reply.id)}
                                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-error hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50"
                                  aria-label="刪除回覆"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <span suppressHydrationWarning className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">{formatRelativeDate(reply.date)}</span>
                          </div>
                        </div>
                        {editingReplyKey === replyKey ? (
                          <div className="mb-2">
                            <textarea
                              value={editReplyContent}
                              onChange={e => setEditReplyContent(e.target.value)}
                              aria-label="編輯回覆內容"
                              rows={2}
                              className="w-full bg-white dark:bg-[#161616] border border-gray-200 dark:border-gray-800 rounded-xl p-2.5 focus:outline-none focus:border-primary text-sm mb-2 text-foreground"
                            />
                            <div className="flex gap-2 justify-end">
                              <button type="button" disabled={isSavingReplyEdit} onClick={() => setEditingReplyKey(null)} className="px-3 py-1.5 min-h-[36px] rounded-full text-xs font-bold text-muted-foreground bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-50">取消</button>
                              <button type="button" disabled={isSavingReplyEdit || !editReplyContent.trim()} onClick={() => handleEditReply(comment.id, reply.id)} className="px-3 py-1.5 min-h-[36px] rounded-full text-xs font-bold text-white dark:text-slate-950 bg-primary hover:bg-primary/90 disabled:opacity-50">{isSavingReplyEdit ? '儲存中...' : '儲存'}</button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-foreground/80 text-sm font-medium break-words [overflow-wrap:anywhere]">{reply.text}</p>
                        )}
                        <div className="mt-2 flex items-center">
                          <button
                            type="button"
                            disabled={Boolean(likingReplyKeys[replyKey])}
                            onClick={() => handleLikeReply(comment.id, reply.id)}
                            aria-label={`為回覆按讚（目前 ${reply.likes?.length || 0} 讚）`}
                            className={`min-h-[36px] px-2 -ml-2 rounded-full flex items-center gap-1 text-xs font-bold transition-colors disabled:opacity-60 ${isReplyLiked ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}
                          >
                            <Heart className="w-3.5 h-3.5 shrink-0" fill={isReplyLiked ? "currentColor" : "none"} />
                            <span>{reply.likes?.length || 0}</span>
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
