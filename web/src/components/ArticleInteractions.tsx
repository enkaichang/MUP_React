'use client';

import { useState } from 'react';
import { ThumbsUp, MessageSquare, Send } from 'lucide-react';
import { likeArticle, addComment } from '@/app/actions/article';
import { Comment } from '@/types/supabase';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';

interface Props {
  articleId: string;
  initialLikesCount: number;
  initialComments: Comment[];
}

export function ArticleInteractions({ articleId, initialLikesCount, initialComments }: Props) {
  const [likes, setLikes] = useState(initialLikesCount);
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLike = async () => {
    // Optimistic update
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
    const success = await addComment(articleId, newComment);
    if (success) {
      // Optimistically add comment to UI (minimal mock for immediate feedback)
      setComments(prev => [...prev, {
        id: Date.now().toString(),
        user_id: 'me', // placeholder
        text: newComment,
        date: new Date().toISOString(),
        likes: []
      }]);
      setNewComment('');
    } else {
      alert('留言失敗或尚未登入');
    }
    setIsSubmitting(false);
  };

  return (
    <div className="mt-8 pt-8 border-t border-gray-200">
      <div className="flex items-center gap-6 mb-8">
        <button 
          onClick={handleLike}
          className="flex items-center gap-2 text-gray-600 hover:text-blue-600 transition-colors bg-gray-100 hover:bg-blue-50 px-4 py-2 rounded-full"
        >
          <ThumbsUp className="w-5 h-5" />
          <span className="font-medium">{likes}</span>
        </button>
        <div className="flex items-center gap-2 text-gray-600 px-4 py-2">
          <MessageSquare className="w-5 h-5" />
          <span className="font-medium">{comments.length}</span>
        </div>
      </div>

      <div className="mb-8 bg-gray-50 p-4 rounded-lg">
        <form onSubmit={handleCommentSubmit} className="flex gap-4">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="新增留言..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            disabled={isSubmitting}
          />
          <button 
            type="submit"
            disabled={isSubmitting || !newComment.trim()}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            留言
          </button>
        </form>
      </div>

      <div className="space-y-6">
        <h3 className="font-semibold text-lg text-gray-900">留言區</h3>
        {comments.length === 0 ? (
          <p className="text-gray-500 text-sm">目前還沒有留言，來搶頭香吧！</p>
        ) : (
          <div className="space-y-4">
            {comments.map((comment, idx) => (
              <div key={comment.id || idx} className="bg-white border border-gray-100 p-4 rounded-lg shadow-sm">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-medium text-gray-800 text-sm">使用者</span>
                  <span className="text-xs text-gray-400">
                    {formatDistanceToNow(new Date(comment.date), { addSuffix: true, locale: zhTW })}
                  </span>
                </div>
                <p className="text-gray-700 text-sm">{comment.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
