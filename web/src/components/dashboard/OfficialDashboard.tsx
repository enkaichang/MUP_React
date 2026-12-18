'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  BarChart3,
  Check,
  Eye,
  FileText,
  Flame,
  Heart,
  MessageSquare,
  Pencil,
  PenSquare,
  Pin,
  Search,
  Share2,
  ShieldCheck,
  Swords,
  Trash2,
  Trophy,
  Vote,
} from 'lucide-react';
import type { Article } from '@/types/supabase';
import type { UserDebateMatch } from '@/app/actions/debate';
import { countArticleComments } from '@/utils/articleStats';
import { DebatePostCard, LikedArticleCard, MatchHistoryCard, ProfileAvatar } from './DashboardShared';
import { DashboardDebatePost, DashboardUserData, toPlainExcerpt } from './types';

interface OfficialDashboardProps {
  userData: DashboardUserData;
  isOwnProfile: boolean;
  articles: Article[];
  debatePosts: DashboardDebatePost[];
  debateHistory: UserDebateMatch[];
  likedArticles: Article[];
  onEditAvatar: () => void;
  onShare: () => Promise<boolean> | boolean | void;
  onDeleteArticle: (id: string) => void;
  deletingArticleId?: string | null;
}

export function OfficialDashboard({
  userData,
  isOwnProfile,
  articles,
  debatePosts,
  debateHistory,
  likedArticles,
  onEditAvatar,
  onShare,
  onDeleteArticle,
  deletingArticleId,
}: OfficialDashboardProps) {
  const [activeTab, setActiveTab] = useState<'authored' | 'debates' | 'matches' | 'liked'>('authored');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (Array.isArray(a.hashtags) && a.hashtags.some((tag) => tag.toLowerCase().includes(q)))
    );
  }, [articles, searchQuery]);

  const topArticles = useMemo(() => {
    return [...articles].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 3);
  }, [articles]);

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
      {/* Official Studio Hero Card */}
      <section className="relative overflow-hidden bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl shadow-sm">
        <div className="h-24 sm:h-28 bg-gradient-to-r from-primary/20 via-secondary/15 to-transparent border-b border-gray-100 dark:border-gray-800/80" />
        <div className="px-6 sm:px-8 pb-6 sm:pb-8 -mt-10 sm:-mt-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0">
            <ProfileAvatar
              userData={userData}
              isOwnProfile={isOwnProfile}
              onEditClick={onEditAvatar}
              ringClassName="ring-4 ring-background dark:ring-[#111111]"
            />
            <div className="min-w-0 pt-1">
              <div className="flex flex-wrap items-center gap-2.5 mb-1">
                <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight break-words">
                  {userData.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/25">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  官方認證帳號
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {userData.username ? `@${userData.username} · ` : ''}
                {isOwnProfile ? '數學無法黨官方出版與內容管理中心' : '數學無法黨官方認證作者'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwnProfile && (
              <>
                <Link
                  href="/forum/edit"
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors"
                >
                  <PenSquare className="w-4 h-4" />
                  撰寫新文章
                </Link>
                <Link
                  href="/admin"
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-background dark:bg-[#161616] text-foreground border border-gray-200 dark:border-gray-800 rounded-full text-sm font-bold hover:bg-muted dark:hover:bg-gray-800 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  後台管理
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

      {/* 4 Editorial KPI Cards */}
      <section aria-label="內容影響力指標" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-muted-foreground">已發布文章</span>
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">{userData.stats.articles}</div>
          <p className="text-[11px] text-muted-foreground mt-1">公開發布內容</p>
        </div>

        <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-muted-foreground">累計閱讀量</span>
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">{userData.stats.views.toLocaleString()}</div>
          <p className="text-[11px] text-muted-foreground mt-1">全站瀏覽總計</p>
        </div>

        <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-muted-foreground">文章總獲讚</span>
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Heart className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">{userData.stats.likes.toLocaleString()}</div>
          <p className="text-[11px] text-muted-foreground mt-1">讀者支持互動</p>
        </div>

        <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-muted-foreground">討論互動數</span>
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">{userData.stats.comments.toLocaleString()}</div>
          <p className="text-[11px] text-muted-foreground mt-1">文章留言總數</p>
        </div>
      </section>

      {/* Main 2-Column Editorial Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Content */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="官方帳號內容分類"
              className="flex items-center bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-1 rounded-full w-max max-w-full overflow-x-auto shadow-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'authored'}
                onClick={() => setActiveTab('authored')}
                className={`px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold whitespace-nowrap transition-all ${
                  activeTab === 'authored'
                    ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                已發布文章 ({articles.length})
              </button>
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
                辯論觀點 ({debatePosts.length})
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
                對戰紀錄 ({debateHistory.length})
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

            {activeTab === 'authored' && articles.length > 3 && (
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋文章標題或標籤..."
                  className="w-full pl-9 pr-3.5 min-h-[40px] text-sm bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            )}
          </div>

          {activeTab === 'authored' && (
            <div className="space-y-4">
              {filteredArticles.length === 0 ? (
                <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                  <FileText className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                  <p className="text-lg font-bold text-foreground mb-1">
                    {articles.length === 0 ? '尚未發布任何文章' : '找不到符合關鍵字的文章'}
                  </p>
                  <p className="text-sm text-muted-foreground mb-6">
                    {articles.length === 0 ? '開始撰寫並發布第一篇官方評論或政策分析。' : '請嘗試其他標題關鍵字或標籤。'}
                  </p>
                  {isOwnProfile && articles.length === 0 && (
                    <Link
                      href="/forum/edit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-primary text-white dark:text-slate-950 rounded-full text-sm font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20"
                    >
                      <PenSquare className="w-4 h-4" />
                      撰寫第一篇文章
                    </Link>
                  )}
                </div>
              ) : (
                filteredArticles.map((article) => (
                  <article
                    key={article.id}
                    className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm hover:shadow-md hover:border-primary/35 transition-all group"
                  >
                    <div className="flex justify-between items-start gap-3 mb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {new Date(article.date).toLocaleDateString()}
                        </span>
                        {article.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-full bg-primary/10 text-primary border border-primary/20">
                            <Pin className="w-3 h-3" />
                            置頂
                          </span>
                        )}
                        {article.async_debate && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-full bg-primary/10 text-primary">
                            <Swords className="w-3 h-3" />
                            含辯論
                          </span>
                        )}
                        {article.poll && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-full bg-secondary/15 text-primary">
                            <Vote className="w-3 h-3" />
                            含投票
                          </span>
                        )}
                      </div>

                      {isOwnProfile && (
                        <div className="flex gap-1.5 shrink-0">
                          <Link
                            href={`/forum/edit/${article.id}`}
                            aria-label="編輯文章"
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-muted-foreground hover:text-primary bg-gray-50 dark:bg-gray-800/80 hover:bg-primary/10 rounded-full transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle(article.id)}
                            disabled={deletingArticleId === article.id}
                            aria-label="刪除文章"
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-muted-foreground hover:text-error bg-gray-50 dark:bg-gray-800/80 hover:bg-error/10 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">
                      <Link href={`/forum/${article.id}`}>{article.title}</Link>
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2 break-words">
                      {article.ai_summary || toPlainExcerpt(article.content, 120)}
                    </p>

                    {Array.isArray(article.hashtags) && article.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {article.hashtags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-muted text-muted-foreground"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-6 text-xs font-semibold text-muted-foreground pt-3 border-t border-gray-100 dark:border-gray-800/80">
                      <span className="flex items-center gap-1.5">
                        <Eye className="w-4 h-4" />
                        {article.views || 0}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4" />
                        {countArticleComments(article.comments)}
                      </span>
                      <span className="flex items-center gap-1.5 text-primary">
                        <Heart className="w-4 h-4 fill-current" />
                        {article.likes?.length || 0}
                      </span>
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {activeTab === 'debates' && (
            <div className="space-y-4">
              {debatePosts.length === 0 ? (
                <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                  <MessageSquare className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                  <p className="text-lg font-bold text-foreground mb-1">尚未發表非同步辯論觀點</p>
                  <p className="text-sm text-muted-foreground">在論壇議題下方發表的正反方觀點會顯示在此。</p>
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
                  <p className="text-sm text-muted-foreground">參與 1v1 即時辯論後，對戰結果將顯示於此。</p>
                </div>
              ) : (
                debateHistory.map((match) => (
                  <MatchHistoryCard key={match.id} match={match} isOwnProfile={isOwnProfile} />
                ))
              )}
            </div>
          )}

          {activeTab === 'liked' && (
            <div className="space-y-4">
              {likedArticles.length === 0 ? (
                <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-12 text-center">
                  <Heart className="w-12 h-12 mx-auto mb-3 text-muted-foreground/35" />
                  <p className="text-lg font-bold text-foreground mb-1">尚無按讚收藏的文章</p>
                  <p className="text-sm text-muted-foreground">在論壇為感興趣的文章點讚後，即可在此快速回顧。</p>
                </div>
              ) : (
                likedArticles.map((article) => <LikedArticleCard key={article.id} article={article} />)
              )}
            </div>
          )}
        </div>

        {/* Right Editorial Sidebar */}
        <aside className="lg:col-span-4 min-w-0 space-y-6">
          {/* Top Performing Articles */}
          <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
            <h2 className="text-base font-black text-foreground flex items-center gap-2 mb-4">
              <Flame className="w-4 h-4 text-primary" />
              熱門文章排行
            </h2>
            {topArticles.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">發布文章後將顯示閱讀排行。</p>
            ) : (
              <div className="space-y-3">
                {topArticles.map((article, idx) => (
                  <Link
                    key={article.id}
                    href={`/forum/${article.id}`}
                    className="flex items-start gap-3 p-3 rounded-2xl hover:bg-muted/60 dark:hover:bg-gray-800/50 transition-colors group"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                        idx === 0
                          ? 'bg-primary text-white dark:text-slate-950'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-foreground line-clamp-2 group-hover:text-primary transition-colors">
                        {article.title}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3" />
                          {article.views || 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <Heart className="w-3 h-3" />
                          {article.likes?.length || 0}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Compact Debate Standing */}
          <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-black text-foreground flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                即時辯論戰績
              </h2>
              <Link href="/debate" className="text-xs font-bold text-primary hover:underline">
                前往大廳
              </Link>
            </div>
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-muted/50 dark:bg-gray-900/50 mb-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-primary" />
                <span className="text-sm font-bold text-foreground">{userData.stats.debateRank}</span>
              </div>
              <span className="text-sm font-black text-primary">{userData.stats.debateElo} ELO</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-muted/40 dark:bg-gray-900/40">
                <div className="text-base font-black text-foreground">{userData.stats.wins}</div>
                <div className="text-muted-foreground">勝場</div>
              </div>
              <div className="p-2.5 rounded-xl bg-muted/40 dark:bg-gray-900/40">
                <div className="text-base font-black text-foreground">{userData.stats.losses}</div>
                <div className="text-muted-foreground">敗場</div>
              </div>
              <div className="p-2.5 rounded-xl bg-muted/40 dark:bg-gray-900/40">
                <div className="text-base font-black text-foreground">{userData.stats.draws}</div>
                <div className="text-muted-foreground">和局</div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
