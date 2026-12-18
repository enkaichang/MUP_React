'use client';

import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { MessageSquare, ThumbsUp, Eye, Pin } from 'lucide-react';
import { motion } from 'framer-motion';
import { ArticleWithScore } from '@/types/supabase';
import { countArticleComments } from '@/utils/articleStats';

interface ArticleCardProps {
  article: ArticleWithScore;
}

export function ArticleCard({ article }: ArticleCardProps) {
  const commentCount = article._comment_count ?? countArticleComments(article.comments);
  const likeCount = Array.isArray(article.likes) ? article.likes.length : 0;
  const viewCount = article.views || 0;
  
  let dateText = '';
  try {
    const articleDate = new Date(article.date);
    if (!isNaN(articleDate.getTime())) {
      dateText = formatDistanceToNow(articleDate, { addSuffix: true, locale: zhTW });
    } else {
      dateText = '未知時間';
    }
  } catch {
    dateText = '未知時間';
  }

  // extract snippet text from HTML content or plain text
  const rawContent = article.content || '';
  const plainText = rawContent.replace(/<[^>]+>/g, '').trim();
  const snippet = plainText.substring(0, 150) + (plainText.length > 150 ? '...' : '');

  return (
    <Link href={`/forum/${article.id}`} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
      <motion.div 
        whileHover={{ y: -4, scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className="bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-lg p-5 shadow-sm hover:shadow-lg"
      >
        
        <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2 min-w-0 flex-1 break-words">
            {article.pinned && <Pin className="w-5 h-5 text-primary fill-current shrink-0" />}
            <span className="min-w-0 break-words">{article.title}</span>
          </h2>
          <span suppressHydrationWarning className="text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap shrink-0">{dateText}</span>
        </div>
        
        <p className="text-gray-600 dark:text-gray-300 text-sm mb-4 line-clamp-3 break-words">
          {snippet}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4">
          
          <div className="flex gap-2 flex-wrap">
            {article.hashtags?.map((tag) => (
              <span key={tag} className="bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 px-2 py-1 rounded-full text-xs font-medium">
                #{tag}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-1" title="觀看數">
              <Eye className="w-4 h-4" />
              <span>{viewCount}</span>
            </div>
            <div className="flex items-center gap-1" title="按讚數">
              <ThumbsUp className="w-4 h-4" />
              <span>{likeCount}</span>
            </div>
            <div className="flex items-center gap-1" title="留言數">
              <MessageSquare className="w-4 h-4" />
              <span>{commentCount}</span>
            </div>
          </div>
          
        </div>
      </motion.div>
    </Link>
  );
}
