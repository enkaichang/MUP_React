'use client';

import { useState } from 'react';
import { votePoll } from '@/app/actions/article';
import { BarChart3, CheckCircle2, Circle } from 'lucide-react';
import { useRouter } from 'next/navigation';

export interface PollOptionView {
  id: number;
  text: string;
  votes?: string[];
  voteCount?: number;
  hasVoted?: boolean;
}

export interface PollView {
  options: PollOptionView[];
  totalVotes?: number;
}

interface ArticlePollProps {
  articleId: string;
  initialPoll: PollView;
  currentUserId?: string;
  question?: string;
}

function getOptionVoteCount(opt: PollOptionView): number {
  return typeof opt.voteCount === 'number' ? opt.voteCount : (opt.votes || []).length;
}

function getOptionHasVoted(opt: PollOptionView, currentUserId?: string): boolean {
  if (typeof opt.hasVoted === 'boolean') return opt.hasVoted;
  return Boolean(currentUserId && (opt.votes || []).includes(currentUserId));
}

export function ArticlePoll({ articleId, initialPoll, currentUserId, question = "公投討論投票" }: ArticlePollProps) {
  const [prevInitialPoll, setPrevInitialPoll] = useState<PollView>(initialPoll);
  const [poll, setPoll] = useState<PollView>(initialPoll);
  const [isVoting, setIsVoting] = useState(false);
  const router = useRouter();

  if (initialPoll !== prevInitialPoll) {
    setPrevInitialPoll(initialPoll);
    setPoll(initialPoll);
  }

  if (!poll || !poll.options) return null;

  const totalVotes = poll.options.reduce((sum, opt) => sum + getOptionVoteCount(opt), 0);

  const handleVote = async (optionId: number) => {
    if (!currentUserId) {
      // Need to login, redirect to login
      router.push(`/login?next=/forum/${articleId}`);
      return;
    }
    
    if (isVoting) return;
    setIsVoting(true);

    const previousPoll = poll;

    // Optimistic update
    const newOptions: PollOptionView[] = poll.options.map(opt => {
      const wasVoted = getOptionHasVoted(opt, currentUserId);
      const currentCount = getOptionVoteCount(opt);
      const existingVotes = opt.votes ? [...opt.votes] : undefined;

      if (opt.id === optionId) {
        const nextHasVoted = !wasVoted;
        const nextCount = wasVoted ? Math.max(0, currentCount - 1) : currentCount + 1;
        const nextVotes = existingVotes
          ? (wasVoted ? existingVotes.filter(id => id !== currentUserId) : [...existingVotes, currentUserId])
          : undefined;
        return {
          ...opt,
          voteCount: nextCount,
          hasVoted: nextHasVoted,
          ...(nextVotes !== undefined ? { votes: nextVotes } : {}),
        };
      }

      const nextCount = wasVoted ? Math.max(0, currentCount - 1) : currentCount;
      const nextVotes = existingVotes ? existingVotes.filter(id => id !== currentUserId) : undefined;
      return {
        ...opt,
        voteCount: nextCount,
        hasVoted: false,
        ...(nextVotes !== undefined ? { votes: nextVotes } : {}),
      };
    });

    setPoll({ ...poll, options: newOptions });

    try {
      const res = await votePoll(articleId, optionId);
      if (!res.success) {
        setPoll(previousPoll);
        alert(res.message || '投票失敗');
        router.refresh();
      }
    } catch {
      setPoll(previousPoll);
      alert('投票失敗，請稍後再試');
    } finally {
      setIsVoting(false);
    }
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
          const optVotes = getOptionVoteCount(opt);
          const pct = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
          const hasVoted = getOptionHasVoted(opt, currentUserId);

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleVote(opt.id)}
              disabled={isVoting}
              aria-pressed={hasVoted}
              className={`w-full text-left group relative flex items-center justify-between gap-3 min-h-[44px] p-4 rounded-2xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 disabled:cursor-wait ${hasVoted ? 'border-primary bg-primary/10' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-[#111111] hover:border-primary dark:hover:border-primary'} cursor-pointer transition-all overflow-hidden`}
            >
              <div 
                className="absolute left-0 top-0 bottom-0 bg-primary/5 transition-all duration-500" 
                style={{ width: `${pct}%` }} 
              />
              <div className="relative flex items-center space-x-3 z-10 min-w-0 flex-1">
                {hasVoted ? (
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground group-hover:text-primary/70 transition-colors shrink-0" />
                )}
                <span className="text-sm font-bold text-foreground break-words">{opt.text}</span>
              </div>
              <div className="relative flex items-center space-x-3 z-10 font-bold shrink-0 whitespace-nowrap">
                <span className="text-xs text-muted-foreground">{optVotes} 票</span>
                <span className="text-sm text-foreground">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap justify-between items-center gap-2 text-xs text-muted-foreground">
        <span>本投票已累計共 <strong className="text-foreground">{totalVotes}</strong> 票</span>
        <span>點擊即可投票（可隨時切換或取消票數）</span>
      </div>
      
    </div>
  );
}
