import Link from 'next/link';
import { Lock, MessageSquare, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { getArticles } from '@/app/actions/article';
import ForumSearchInput from '@/components/ForumSearchInput';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 6;

export default async function ForumHomePage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; q?: string; page?: string }>;
}) {
  const { board, q, page } = await searchParams;
  const currentPage = Math.max(1, parseInt(page || '1', 10));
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
            共創<span className="text-primary">共識</span>的對話空間
          </h1>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground italic text-[10px] md:text-xs font-medium uppercase tracking-widest bg-white dark:bg-[#111111] px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl">
          <Lock className="w-4 h-4" />
          <span>僅限官方發布議題</span>
        </div>
      </header>

      {/* Categories & Filter */}
      <div className="flex flex-col md:flex-row items-center justify-between border-b border-gray-200 mb-10 pb-4 gap-6">
        <div className="flex items-center gap-8 overflow-x-auto w-full md:w-auto">
          <Link href="/forum" className={`pb-4 border-b-2 whitespace-nowrap ${!board ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>全部議題</Link>
          <Link href="/forum?board=社會議題" className={`pb-4 border-b-2 whitespace-nowrap ${board === '社會議題' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>社會議題</Link>
          <Link href="/forum?board=財經" className={`pb-4 border-b-2 whitespace-nowrap ${board === '財經' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>財經</Link>
        </div>
        <ForumSearchInput />
      </div>

      {/* Discussion List */}
      <div className="space-y-6">
        {articles.length > 0 ? (
          articles.map((article: any) => (
            <Link key={article.id} href={`/forum/${article.id}`} className="block">
              <article className={`group relative bg-white dark:bg-[#111111] border ${article.pinned ? 'border-2 border-primary/30' : 'border-gray-200 dark:border-gray-800'} rounded-[2rem] md:rounded-[2.5rem] p-6 md:p-10 hover:shadow-2xl hover:-translate-y-1 transition-all duration-500 cursor-pointer overflow-hidden`}>
                {/* Background Image & Gradient */}
                <div className="absolute inset-0 z-0 pointer-events-none">
                  {article.imgs && article.imgs.length > 0 ? (
                    <>
                      <img src={article.imgs[0]} alt="Thread Cover" className="w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-1000" />
                      <div className="absolute inset-0 bg-gradient-to-l from-transparent via-white/80 dark:via-[#111111]/80 to-white dark:to-[#111111]"></div>
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_right,_var(--color-primary)_0%,_transparent_70%)] opacity-10 dark:opacity-20 group-hover:scale-105 transition-transform duration-1000"></div>
                  )}
                </div>
                
                {article.pinned && (
                  <div className="absolute top-0 right-10 z-20 bg-primary text-white text-[10px] font-bold px-4 py-1 rounded-b-xl uppercase tracking-widest">
                    置頂公告
                  </div>
                )}

                <div className="relative z-10 flex flex-col md:flex-row justify-between gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-4">
                      <span className={`px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full border ${article.pinned ? 'bg-primary text-white border-primary/20' : 'bg-primary/10 text-primary border-primary/20'}`}>
                        {article.hashtags && article.hashtags.length > 0 ? article.hashtags[0] : (board || '綜合討論')}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
                        發布於 {new Date(article.date).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="text-xl md:text-3xl font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors mb-4 font-display line-clamp-2">
                      {article.title}
                    </h3>
                    <p className="text-muted-foreground text-sm md:text-base leading-relaxed max-w-3xl line-clamp-2 md:line-clamp-3">
                      {article.content ? article.content.replace(/<[^>]*>?/gm, '').substring(0, 150) : ''}...
                    </p>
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
          ))
        ) : (
          <div className="text-center py-20 text-muted-foreground">
            <p>目前沒有任何相關議題。</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-16 flex items-center justify-center gap-4">
          {safePage > 1 ? (
            <Link href={pageHref(safePage - 1)} className="p-3 rounded-full border border-gray-200 dark:border-gray-800 hover:bg-primary hover:text-white transition-all">
              <ChevronLeft className="w-5 h-5" />
            </Link>
          ) : (
            <span className="p-3 rounded-full border border-gray-200 dark:border-gray-800 opacity-30 cursor-not-allowed">
              <ChevronLeft className="w-5 h-5" />
            </span>
          )}

          <div className="flex items-center gap-2">
            {pageNumbers.map((p, i) =>
              p === '...' ? (
                <span key={`dots-${i}`} className="px-2 text-muted-foreground">...</span>
              ) : p === safePage ? (
                <span key={p} className="w-10 h-10 flex items-center justify-center bg-primary text-white rounded-full font-bold">
                  {p}
                </span>
              ) : (
                <Link key={p} href={pageHref(p)} className="w-10 h-10 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors font-medium">
                  {p}
                </Link>
              )
            )}
          </div>

          {safePage < totalPages ? (
            <Link href={pageHref(safePage + 1)} className="p-3 rounded-full border border-gray-200 dark:border-gray-800 hover:bg-primary hover:text-white transition-all">
              <ChevronRight className="w-5 h-5" />
            </Link>
          ) : (
            <span className="p-3 rounded-full border border-gray-200 dark:border-gray-800 opacity-30 cursor-not-allowed">
              <ChevronRight className="w-5 h-5" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
