'use client';

import { useState } from 'react';
import { votePoll } from '@/app/actions/article';
import { Poll } from '@/types/supabase';
import { BarChart3, CheckCircle2, Circle, Gavel } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

interface ArticlePollProps {
  articleId: string;
  initialPoll: Poll;
  currentUserId?: string;
  question?: string;
}

export function ArticlePoll({ articleId, initialPoll, currentUserId, question = "公投討論投票" }: ArticlePollProps) {
  const [poll, setPoll] = useState<Poll>(initialPoll);
  const [isVoting, setIsVoting] = useState(false);
  const router = useRouter();

  if (!poll || !poll.options) return null;

  let totalVotes = 0;
  poll.options.forEach(opt => {
    totalVotes += (opt.votes || []).length;
  });

  const handleVote = async (optionId: number) => {
    if (!currentUserId) {
      // Need to login, redirect to login
      router.push(`/login?next=/forum/${articleId}`);
      return;
    }
    
    if (isVoting) return;
    setIsVoting(true);

    // Optimistic update
    const newOptions = poll.options.map(opt => {
      const votes = [...(opt.votes || [])];
      const hasVotedThis = votes.includes(currentUserId);
      
      if (opt.id === optionId) {
        if (hasVotedThis) {
          return { ...opt, votes: votes.filter(id => id !== currentUserId) };
        } else {
          return { ...opt, votes: [...votes, currentUserId] };
        }
      } else {
        return { ...opt, votes: votes.filter(id => id !== currentUserId) };
      }
    });

    setPoll({ ...poll, options: newOptions });

    // Server request
    const res = await votePoll(articleId, optionId);
    if (!res.success) {
      alert(res.message || '投票失敗');
      // Revert if failed (simplest way is to refresh from server, but here we can just router.refresh())
      router.refresh();
    }
    
    setIsVoting(false);
  };

  return (
    <div className="bg-primary/5 border border-primary/20 rounded-2xl p-6 shadow-md my-8">
      <div className="flex items-center space-x-2 text-primary mb-4">
        <BarChart3 className="w-5 h-5" />
        <span className="text-[10px] font-black uppercase tracking-wider">公投討論投票</span>
      </div>
      <h4 className="text-base md:text-lg font-bold text-foreground mb-4">{question}</h4>
      <div className="space-y-3">
        {poll.options.map((opt) => {
          const optVotes = (opt.votes || []).length;
          const pct = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
          const hasVoted = currentUserId && (opt.votes || []).includes(currentUserId);

          return (
            <div 
              key={opt.id}
              onClick={() => handleVote(opt.id)}
              className={`group relative flex items-center justify-between p-4 rounded-2xl border ${hasVoted ? 'border-primary bg-primary/10' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-[#111111] hover:border-primary dark:hover:border-primary'} cursor-pointer transition-all overflow-hidden`}
            >
              <div 
                className="absolute left-0 top-0 bottom-0 bg-primary/5 transition-all duration-500" 
                style={{ width: `${pct}%` }} 
              />
              <div className="relative flex items-center space-x-3 z-10">
                {hasVoted ? (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground group-hover:text-primary/70 transition-colors" />
                )}
                <span className="text-sm font-bold text-foreground">{opt.text}</span>
              </div>
              <div className="relative flex items-center space-x-3 z-10 font-bold">
                <span className="text-xs text-muted-foreground">{optVotes} 票</span>
                <span className="text-sm text-foreground">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex justify-between items-center text-xs text-muted-foreground">
        <span>本投票已累計共 <strong className="text-foreground">{totalVotes}</strong> 票</span>
        <span>點擊即可投票（可隨時切換或取消票數）</span>
      </div>
      
    </div>
  );
}
