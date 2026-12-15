'use client';

import { useState } from 'react';
import { ThumbsUp, MessageSquare, Send, Edit2, Trash2, Reply, Heart } from 'lucide-react';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { likeArticle, addComment, deleteCommentAction, editCommentAction, likeCommentAction, addReplyAction } from '@/app/actions/article';
import { Comment, CommentReply } from '@/types/supabase';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';

interface Props {
  articleId: string;
  initialLikesCount: number;
  initialComments: Comment[];
  userMap?: Record<string, string>;
  currentUserId?: string;
}

export function ArticleInteractions({ articleId, initialLikesCount, initialComments, userMap = {}, currentUserId }: Props) {
  const [likes, setLikes] = useState(initialLikesCount);
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  
  const [replyingCommentId, setReplyingCommentId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');

  const handleLike = async () => {
    setLikes(prev => prev + 1);
    const success = await likeArticle(articleId);
    if (!success) {
      setLikes(prev => prev - 1);
      alert('按讚失敗或尚未登入');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const rawRes: boolean | { success: boolean; id?: string; error?: string } = await addComment(articleId, newComment);
    const res = typeof rawRes === 'boolean' ? { success: rawRes } : rawRes;
    if (res.success) {
      setComments(prev => [...prev, {
        id: res.id || Date.now().toString(),
        author: currentUserId || 'me',
        text: newComment,
        date: new Date().toISOString(),
        likes: [],
        replies: []
      }]);
      setNewComment('');
    } else {
      alert(res.error || '留言失敗或尚未登入');
    }
    setIsSubmitting(false);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm('確定要刪除這則留言嗎？')) return;
    const success = await deleteCommentAction(articleId, commentId);
    if (success) {
      setComments(prev => prev.filter(c => c.id !== commentId));
    } else {
      alert('刪除失敗');
    }
  };

  const handleEditComment = async (commentId: string) => {
    if (!editContent.trim()) return;
    const success = await editCommentAction(articleId, commentId, editContent);
    if (success) {
      setComments(prev => prev.map(c => c.id === commentId ? { ...c, text: editContent } : c));
      setEditingCommentId(null);
    } else {
      alert('編輯失敗');
    }
  };

  const handleLikeComment = async (commentId: string) => {
    if (!currentUserId) {
      alert('請先登入');
      return;
    }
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
    }
  };

  const handleReplySubmit = async (commentId: string) => {
    if (!replyContent.trim()) return;
    const rawRes: boolean | { success: boolean; id?: string; error?: string } = await addReplyAction(articleId, commentId, replyContent);
    const res = typeof rawRes === 'boolean' ? { success: rawRes } : rawRes;
    if (res.success) {
      const newReply: CommentReply = {
        id: res.id || Date.now().toString(),
        author: currentUserId || 'me',
        text: replyContent,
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
  };

  return (
    <div className="mt-8">
      <div className="flex items-center gap-4 mb-12">
        <button 
          type="button"
          onClick={handleLike}
          aria-label={`為文章按讚（目前 ${likes} 讚）`}
          className="group flex items-center gap-3 bg-primary/5 hover:bg-primary/10 border border-primary/20 hover:border-primary/30 px-6 py-3 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ThumbsUp className="w-5 h-5 text-primary group-hover:scale-110 transition-transform" />
          <span className="font-bold text-primary">{likes}</span>
        </button>
        <div className="flex items-center gap-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-6 py-3 rounded-full">
          <MessageSquare className="w-5 h-5 text-muted-foreground" />
          <span className="font-bold text-muted-foreground">{comments.length}</span>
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
            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest">{comments.length} 則留言</span>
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
                        <button onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditContent(comment.text);
                        }} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="編輯留言">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteComment(comment.id)} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="刪除留言">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full whitespace-nowrap shrink-0">
                      {formatDistanceToNow(new Date(comment.date), { addSuffix: true, locale: zhTW })}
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
                      <button type="button" onClick={() => setEditingCommentId(null)} className="px-4 py-2 min-h-[44px] rounded-full text-xs font-bold text-muted-foreground bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">取消</button>
                      <button type="button" onClick={() => handleEditComment(comment.id)} className="px-4 py-2 min-h-[44px] rounded-full text-xs font-bold text-white dark:text-slate-950 bg-primary hover:bg-primary/90">儲存</button>
                    </div>
                  </div>
                ) : (
                  <p className="text-foreground/80 leading-relaxed font-medium mb-4 break-words [overflow-wrap:anywhere]">{comment.text}</p>
                )}

                <div className="flex items-center gap-2 border-t border-gray-100 dark:border-gray-800 pt-2">
                  <button type="button" onClick={() => handleLikeComment(comment.id)} aria-label={`為留言按讚（目前 ${comment.likes?.length || 0} 讚）`} className={`min-h-[44px] px-3 -ml-2 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors ${comment.likes?.includes(currentUserId || '') ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}>
                    <Heart className="w-4 h-4 shrink-0" fill={comment.likes?.includes(currentUserId || '') ? "currentColor" : "none"} />
                    <span>{comment.likes?.length || 0}</span>
                  </button>
                  <button onClick={() => {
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
                        <button type="button" onClick={() => handleReplySubmit(comment.id)} className="shrink-0 min-h-[44px] bg-primary text-white dark:text-slate-950 px-4 rounded-full text-xs font-bold hover:bg-primary/90">送出</button>
                        <button type="button" onClick={() => setReplyingCommentId(null)} className="shrink-0 min-h-[44px] text-muted-foreground px-3 rounded-full text-xs font-bold hover:text-foreground">取消</button>
                      </div>
                    </div>
                  </div>
                )}

                {comment.replies && comment.replies.length > 0 && (
                  <div className="mt-4 space-y-3 pl-3 sm:pl-4 border-l-2 border-gray-100 dark:border-gray-800">
                    {comment.replies.map(reply => (
                      <div key={reply.id} className="bg-gray-50/50 dark:bg-gray-800/50 p-4 rounded-2xl">
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                          <span className="font-bold text-foreground text-xs min-w-0 break-words">{userMap[reply.author] || reply.author || '匿名使用者'}</span>
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">{formatDistanceToNow(new Date(reply.date), { addSuffix: true, locale: zhTW })}</span>
                        </div>
                        <p className="text-foreground/80 text-sm font-medium break-words [overflow-wrap:anywhere]">{reply.text}</p>
                      </div>
                    ))}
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
