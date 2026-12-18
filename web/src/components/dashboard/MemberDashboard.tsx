'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  Check,
  Flame,
  Heart,
  MessageSquare,
  Scale,
  Share2,
  Swords,
  Trophy,
  User,
} from 'lucide-react';
import type { Article } from '@/types/supabase';
import type { UserDebateMatch } from '@/app/actions/debate';
import { DebatePostCard, LikedArticleCard, MatchHistoryCard, ProfileAvatar } from './DashboardShared';
import { DashboardDebatePost, DashboardUserData, getRankInfo } from './types';

interface MemberDashboardProps {
  userData: DashboardUserData;
  isOwnProfile: boolean;
  debatePosts: DashboardDebatePost[];
  debateHistory: UserDebateMatch[];
  likedArticles: Article[];
  onEditAvatar: () => void;
  onShare: () => Promise<boolean> | boolean | void;
}

export function MemberDashboard({
  userData,
  isOwnProfile,
  debatePosts,
  debateHistory,
  likedArticles,
  onEditAvatar,
  onShare,
}: MemberDashboardProps) {
  const [activeTab, setActiveTab] = useState<'debates' | 'matches' | 'liked'>('debates');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const rankInfo = useMemo(() => getRankInfo(userData.stats.debateElo), [userData.stats.debateElo]);

  const totalMatches = userData.stats.wins + userData.stats.losses + userData.stats.draws;
  const winRate = totalMatches > 0 ? `${Math.round((userData.stats.wins / totalMatches) * 100)}%` : '--';

  const totalDebateLikes = useMemo(
    () =>
      debatePosts.reduce(
        (sum, p) => sum + (Array.isArray(p.liked_by_users) ? p.liked_by_users.length : 0),
        0
      ),
    [debatePosts]
  );

  const stanceCounts = useMemo(() => {
    const counts = { pro: 0, con: 0 };
    for (const p of debatePosts) {
      if (p.stance === 'pro') counts.pro += 1;
      else if (p.stance === 'con') counts.con += 1;
    }
    return counts;
  }, [debatePosts]);
  const totalStancePosts = stanceCounts.pro + stanceCounts.con;

  const handleCopyShare = async () => {
    const ok = await onShare();
    if (ok === false) return;
    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
      {/* Member Civic Debater Hero Card */}
      <section className="relative overflow-hidden bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl shadow-sm p-6 sm:p-8">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-secondary to-primary/40" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <ProfileAvatar
              userData={userData}
              isOwnProfile={isOwnProfile}
              onEditClick={onEditAvatar}
              ringClassName="ring-4 ring-primary/15"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
                <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight break-words">
                  {userData.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-muted text-muted-foreground border border-gray-200 dark:border-gray-700">
                  <User className="w-3.5 h-3.5" />
                  一般會員
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                  <Trophy className="w-3.5 h-3.5" />
                  {rankInfo.name} · {userData.stats.debateElo}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {userData.username ? `@${userData.username} · ` : ''}
                {isOwnProfile ? '管理您的辯論戰績、論壇觀點與收藏內容' : '數學無法黨社群公民辯手'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwnProfile && (
              <>
                <Link
                  href="/debate"
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  進入辯論大廳
                </Link>
                <Link
                  href="/forum"
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-background dark:bg-[#161616] text-foreground border border-gray-200 dark:border-gray-800 rounded-full text-sm font-bold hover:bg-muted dark:hover:bg-gray-800 transition-colors"
                >
                  前往論壇
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={handleCopyShare}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-background dark:bg-[#161616] text-foreground border border-gray-200 dark:border-gray-800 rounded-full text-sm font-bold hover:bg-muted dark:hover:bg-gray-800 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-primary" /> : <Share2 className="w-4 h-4" />}
              {copied ? '已複製連結' : '分享主頁'}
            </button>
          </div>
        </div>
      </section>

      {/* Bento Stats Row */}
      <section aria-label="辯論與社群統計" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Debate Arena & Rank Progress Card */}
        <div className="lg:col-span-7 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary mb-1">
                <Trophy className="w-4 h-4" />
                即時辯論段位
              </div>
              <h2 className="text-2xl font-black text-foreground">{rankInfo.name}</h2>
            </div>
            <div className="text-right">
              <div className="text-3xl font-black text-primary leading-none">{userData.stats.debateElo}</div>
              <span className="text-[11px] font-bold text-muted-foreground">ELO 積分</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground mb-2">
              <span>{rankInfo.prevThreshold}</span>
              <span>
                {rankInfo.nextThreshold ? `距離下一段位還差 ${Math.max(0, rankInfo.nextThreshold - userData.stats.debateElo)} 分` : '已達最高段位'}
              </span>
              <span>{rankInfo.nextThreshold ?? 'MAX'}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-500"
                style={{ width: `${rankInfo.progressPercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 pt-2 border-t border-gray-100 dark:border-gray-800/80 text-center">
            <div className="p-2.5 rounded-2xl bg-primary/10">
              <div className="text-lg sm:text-xl font-black text-primary">{userData.stats.wins}</div>
              <div className="text-[11px] font-bold text-muted-foreground">勝場</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-muted/60 dark:bg-gray-800/60">
              <div className="text-lg sm:text-xl font-black text-muted-foreground">{userData.stats.losses}</div>
              <div className="text-[11px] font-bold text-muted-foreground">敗場</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-muted/60 dark:bg-gray-800/60">
              <div className="text-lg sm:text-xl font-black text-foreground">{userData.stats.draws}</div>
              <div className="text-[11px] font-bold text-muted-foreground">和局</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-primary/10">
              <div className="text-lg sm:text-xl font-black text-primary">{winRate}</div>
              <div className="text-[11px] font-bold text-muted-foreground">勝率</div>
            </div>
          </div>
        </div>

        {/* Community Engagement Summary */}
        <div className="lg:col-span-5 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-foreground flex items-center gap-2">
              <Flame className="w-4 h-4 text-primary" />
              社群參與概覽
            </h2>
            <span className="text-xs font-semibold text-muted-foreground">公開活動</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-muted/50 dark:bg-gray-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                <MessageSquare className="w-3.5 h-3.5 text-primary" />
                辯論投稿
              </div>
              <div className="text-2xl font-black text-foreground">{debatePosts.length}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-muted/50 dark:bg-gray-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                <Heart className="w-3.5 h-3.5 text-primary" />
                辯論觀點獲讚
              </div>
              <div className="text-2xl font-black text-foreground">{totalDebateLikes}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-muted/50 dark:bg-gray-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                <Bookmark className="w-3.5 h-3.5 text-primary" />
                按讚收藏
              </div>
              <div className="text-2xl font-black text-foreground">{likedArticles.length}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-muted/50 dark:bg-gray-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                <Scale className="w-3.5 h-3.5 text-primary" />
                即時辯論場次
              </div>
              <div className="text-2xl font-black text-foreground">{totalMatches}</div>
            </div>
          </div>

          {totalStancePosts > 0 && (
            <div className="pt-2 border-t border-gray-100 dark:border-gray-800/80">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground mb-2">
                <span>投稿立場分佈</span>
                <span>
                  正 {stanceCounts.pro} · 反 {stanceCounts.con}
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-muted">
                {stanceCounts.pro > 0 && (
                  <div
                    className="bg-primary h-full"
                    style={{ width: `${(stanceCounts.pro / totalStancePosts) * 100}%` }}
                  />
                )}
                {stanceCounts.con > 0 && (
                  <div
                    className="bg-error h-full"
                    style={{ width: `${(stanceCounts.con / totalStancePosts) * 100}%` }}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Tabs (No Article Publishing UI for Regular Accounts) */}
      <section className="space-y-5">
        <div
          role="tablist"
          aria-label="個人活動紀錄分類"
          className="flex items-center bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-1 rounded-full w-max max-w-full overflow-x-auto shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'debates'}
            onClick={() => setActiveTab('debates')}
            className={`px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold whitespace-nowrap transition-all ${
              activeTab === 'debates'
                ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            辯論投稿 ({debatePosts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'matches'}
            onClick={() => setActiveTab('matches')}
            className={`px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold whitespace-nowrap transition-all ${
              activeTab === 'matches'
                ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            即時辯論戰績 ({debateHistory.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'liked'}
            onClick={() => setActiveTab('liked')}
            className={`px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold whitespace-nowrap transition-all ${
              activeTab === 'liked'
                ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            按讚收藏 ({likedArticles.length})
          </button>
        </div>

        {activeTab === 'debates' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {debatePosts.length === 0 ? (
              <div className="md:col-span-2 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                <MessageSquare className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                <p className="text-lg font-bold text-foreground mb-1">尚未參與任何非同步辯論</p>
                <p className="text-sm text-muted-foreground mb-6">在論壇文章下方的辯論區發表觀點後將會顯示在此。</p>
                {isOwnProfile && (
                  <Link
                    href="/forum"
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
                  >
                    前往論壇參與辯論
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            ) : (
              debatePosts.map((post) => <DebatePostCard key={post.id} post={post} />)
            )}
          </div>
        )}

        {activeTab === 'matches' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {debateHistory.length === 0 ? (
              <div className="md:col-span-2 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                <Swords className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                <p className="text-lg font-bold text-foreground mb-1">尚無即時辯論對戰紀錄</p>
                <p className="text-sm text-muted-foreground mb-6">加入 1v1 即時辯論配對，累積您的 ELO 積分與段位！</p>
                {isOwnProfile && (
                  <Link
                    href="/debate"
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
                  >
                    前往辯論大廳配對
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            ) : (
              debateHistory.map((match) => (
                <MatchHistoryCard key={match.id} match={match} isOwnProfile={isOwnProfile} />
              ))
            )}
          </div>
        )}

        {activeTab === 'liked' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {likedArticles.length === 0 ? (
              <div className="md:col-span-2 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                <Heart className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                <p className="text-lg font-bold text-foreground mb-1">尚未按讚收藏任何文章</p>
                <p className="text-sm text-muted-foreground mb-6">在論壇點讚文章後，即可在此集中瀏覽。</p>
                {isOwnProfile && (
                  <Link
                    href="/forum"
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
                  >
                    探索論壇文章
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            ) : (
              likedArticles.map((article) => <LikedArticleCard key={article.id} article={article} />)
            )}
          </div>
        )}
      </section>
    </div>
  );
}
