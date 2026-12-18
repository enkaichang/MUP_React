import { Suspense } from 'react';
import Link from 'next/link';
import { Lock, MessageSquare, Heart, ChevronLeft, ChevronRight, PenSquare } from 'lucide-react';
import { getArticles } from '@/app/actions/article';
import ForumSearchInput from '@/components/ForumSearchInput';
import { sanitizeUrl } from '@/utils/url';
import { createClient } from '@/utils/supabase/server';
import type { ArticleWithScore } from '@/types/supabase';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 6;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeCoverImage(src?: string | null): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  return sanitizeUrl(trimmed, '');
}

export default async function ForumHomePage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; q?: string; page?: string }>;
}) {
  const { board, q, page } = await searchParams;
  const parsedPage = parseInt(page || '1', 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let isOfficial = false;
  if (user) {
    const { data: profile } = await supabase
      .from('users')
      .select('is_official')
      .eq('user_id', user.id)
      .maybeSingle();
    isOfficial = Boolean(profile?.is_official);
  }

  const allArticles = await getArticles(board, q);
  const totalPages = Math.max(1, Math.ceil(allArticles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const articles = allArticles.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Build query string helper (preserves board & q, sets page)
  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (board) params.set('board', board);
    if (q) params.set('q', q);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return `/forum${qs ? `?${qs}` : ''}`;
  }

  // Compute page numbers to show (always show first, last, current ±1)
  function getPageNumbers(): (number | '...')[] {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | '...')[] = [];
    const addPage = (n: number) => { if (!pages.includes(n)) pages.push(n); };
    addPage(1);
    if (safePage - 1 > 2) pages.push('...');
    for (let i = Math.max(2, safePage - 1); i <= Math.min(totalPages - 1, safePage + 1); i++) addPage(i);
    if (safePage + 1 < totalPages - 1) pages.push('...');
    addPage(totalPages);
    return pages;
  }

  const pageNumbers = getPageNumbers();

  return (
    <div className="flex-grow w-full max-w-7xl mx-auto px-6 md:px-12 py-16 relative">
      {/* Header Section */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
             <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
             <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 數位論壇</span>
          </div>
          <h1 className="text-4xl md:text-7xl font-bold tracking-tighter leading-[1.1] font-display mt-2 md:mt-0">
            <span className="text-primary">數學無法黨</span>的文章
          </h1>
        </div>
        {isOfficial ? (
          <Link
            href="/forum/edit"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-primary text-white dark:text-slate-950 text-xs font-bold uppercase tracking-widest shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors shrink-0"
          >
            <PenSquare className="w-4 h-4" />
            <span>發布新文章</span>
          </Link>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground italic text-[10px] md:text-xs font-medium uppercase tracking-widest bg-white dark:bg-[#111111] px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl">
            <Lock className="w-4 h-4" />
            <span>僅限官方發布議題</span>
          </div>
        )}
      </header>

      {/* Categories & Filter */}
      <div className="flex flex-col md:flex-row items-center justify-between border-b border-gray-200 dark:border-gray-800 mb-10 pb-4 gap-6">
        <div className="flex items-center gap-6 sm:gap-8 overflow-x-auto w-full md:w-auto">
          <Link href="/forum" className={`inline-flex items-center min-h-[44px] py-3 border-b-2 whitespace-nowrap ${!board ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>全部議題</Link>
          <Link href="/forum?board=社會議題" className={`inline-flex items-center min-h-[44px] py-3 border-b-2 whitespace-nowrap ${board === '社會議題' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>社會議題</Link>
          <Link href="/forum?board=財經" className={`inline-flex items-center min-h-[44px] py-3 border-b-2 whitespace-nowrap ${board === '財經' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>財經</Link>
        </div>
        <Suspense fallback={<div className="w-full md:w-72 h-[44px] rounded-full bg-gray-100 dark:bg-gray-800 animate-pulse" />}>
          <ForumSearchInput />
        </Suspense>
      </div>

      {/* Discussion List */}
      <div className="space-y-6">
        {articles.length > 0 ? (
          articles.map((article: ArticleWithScore) => {
            const coverImg = article.imgs && article.imgs.length > 0 ? sanitizeCoverImage(article.imgs[0]) : '';
            return (
            <Link key={article.id} href={`/forum/${article.id}`} className="block">
              <article className={`group relative bg-white dark:bg-[#111111] border ${article.pinned ? 'border-2 border-primary/30' : 'border-gray-200 dark:border-gray-800'} rounded-[2rem] md:rounded-[2.5rem] p-6 md:p-10 hover:shadow-2xl hover:-translate-y-1 transition-all duration-500 cursor-pointer overflow-hidden`}>
                {/* Background Image & Gradient */}
                <div className="absolute inset-0 z-0 pointer-events-none">
                  {coverImg ? (
                    <>
                      <img src={coverImg} alt="" className="w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-1000" />
                      <div className="absolute inset-0 bg-gradient-to-l from-transparent via-white/80 dark:via-[#111111]/80 to-white dark:to-[#111111]"></div>
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_right,_var(--color-primary)_0%,_transparent_70%)] opacity-10 dark:opacity-20 group-hover:scale-105 transition-transform duration-1000"></div>
                  )}
                </div>
                
                {article.pinned && (
                  <div className="relative sm:absolute sm:top-0 sm:right-10 z-20 inline-flex mb-3 sm:mb-0 bg-primary text-white dark:text-slate-950 text-[10px] font-bold px-4 py-1 rounded-full sm:rounded-t-none sm:rounded-b-xl uppercase tracking-widest">
                    置頂公告
                  </div>
                )}

                <div className="relative z-10 flex flex-col md:flex-row justify-between gap-6">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4">
                      <span className={`px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full border max-w-full break-words ${article.pinned ? 'bg-primary text-white dark:text-slate-950 border-primary/20' : 'bg-primary/10 text-primary border-primary/20'}`}>
                        {article.hashtags && article.hashtags.length > 0 ? article.hashtags[0] : (board || '綜合討論')}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
                        {(() => {
                          const d = new Date(article.date);
                          return !isNaN(d.getTime()) ? `發布於 ${d.toLocaleDateString('zh-TW')}` : '發布時間未知';
                        })()}
                      </span>
                    </div>
                    <h3 className="text-xl md:text-3xl font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors mb-4 font-display line-clamp-2 break-words">
                      {article.title}
                    </h3>
                    {(() => {
                      const plainText = article.content ? article.content.replace(/<[^>]*>?/gm, '').trim() : '';
                      if (!plainText) return null;
                      return (
                        <p className="text-muted-foreground text-sm md:text-base leading-relaxed max-w-3xl line-clamp-2 md:line-clamp-3 break-words">
                          {plainText.substring(0, 150)}{plainText.length > 150 ? '...' : ''}
                        </p>
                      );
                    })()}
                  </div>
                  <div className="flex md:flex-col justify-between items-end md:w-32 mt-2 md:mt-0">
                    <div className="flex -space-x-3">
                      {/* Decorative elements */}
                    </div>
                    <div className="flex items-center gap-4 text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4" />
                        <span className="text-sm font-medium">{article._comment_count || 0}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Heart className="w-4 h-4" />
                        <span className="text-sm font-medium">{Array.isArray(article.likes) ? article.likes.length : 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </Link>
            );
          })
        ) : (
          <div className="text-center py-20 text-muted-foreground space-y-4">
            <p>目前沒有任何文章。</p>
            {(board || q) && (
              <Link
                href="/forum"
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-full bg-primary text-white dark:text-slate-950 text-sm font-bold hover:bg-primary/90 transition-colors"
              >
                清除篩選
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-16 flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          {safePage > 1 ? (
            <Link href={pageHref(safePage - 1)} aria-label="上一頁" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2.5 rounded-full border border-gray-200 dark:border-gray-800 hover:bg-primary hover:text-white dark:hover:text-slate-950 transition-all">
              <ChevronLeft className="w-5 h-5" />
            </Link>
          ) : (
            <span aria-disabled="true" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2.5 rounded-full border border-gray-200 dark:border-gray-800 opacity-30 cursor-not-allowed">
              <ChevronLeft className="w-5 h-5" />
            </span>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            {pageNumbers.map((p, i) =>
              p === '...' ? (
                <span key={`dots-${i}`} className="px-2 text-muted-foreground">...</span>
              ) : p === safePage ? (
                <span key={p} aria-current="page" className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-primary text-white dark:text-slate-950 rounded-full font-bold">
                  {p}
                </span>
              ) : (
                <Link key={p} href={pageHref(p)} className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors font-medium">
                  {p}
                </Link>
              )
            )}
          </div>

          {safePage < totalPages ? (
            <Link href={pageHref(safePage + 1)} aria-label="下一頁" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2.5 rounded-full border border-gray-200 dark:border-gray-800 hover:bg-primary hover:text-white dark:hover:text-slate-950 transition-all">
              <ChevronRight className="w-5 h-5" />
            </Link>
          ) : (
            <span aria-disabled="true" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2.5 rounded-full border border-gray-200 dark:border-gray-800 opacity-30 cursor-not-allowed">
              <ChevronRight className="w-5 h-5" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
