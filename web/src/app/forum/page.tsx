import Link from 'next/link';
import { Lock, Search, MessageSquare, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { getArticles } from '@/app/actions/article';

export const dynamic = 'force-dynamic';

export default async function ForumHomePage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string }>;
}) {
  const { board } = await searchParams;
  const articles = await getArticles(board);

  return (
    <div className="flex-grow w-full max-w-7xl mx-auto px-6 md:px-12 py-16">
      {/* Header Section */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
             <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
             <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 數位論壇</span>
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tighter leading-[1.1] font-display">
            共創<span className="text-primary">共識</span>的對話空間
          </h1>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground italic text-xs font-medium uppercase tracking-widest bg-white px-4 py-2 border border-gray-200 rounded-xl">
          <Lock className="w-4 h-4" />
          <span>僅限官方發布議題</span>
        </div>
      </header>

      {/* Categories & Filter */}
      <div className="flex flex-col md:flex-row items-center justify-between border-b border-gray-200 mb-10 pb-4 gap-6">
        <div className="flex items-center gap-8 overflow-x-auto w-full md:w-auto">
          <Link href="/forum" className={`pb-4 border-b-2 whitespace-nowrap ${!board ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>全部議題</Link>
          <Link href="/forum?board=政策討論" className={`pb-4 border-b-2 whitespace-nowrap ${board === '政策討論' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>政策討論</Link>
          <Link href="/forum?board=邏輯辯證" className={`pb-4 border-b-2 whitespace-nowrap ${board === '邏輯辯證' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>邏輯辯證</Link>
          <Link href="/forum?board=社會事件" className={`pb-4 border-b-2 whitespace-nowrap ${board === '社會事件' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>社會事件</Link>
          <Link href="/forum?board=官方公告" className={`pb-4 border-b-2 whitespace-nowrap ${board === '官方公告' ? 'border-primary text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground transition-colors'}`}>官方公告</Link>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <input type="text" placeholder="搜尋關鍵字..." className="w-full bg-white border border-gray-200 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:border-primary transition-colors text-sm text-foreground" />
        </div>
      </div>

      {/* Discussion List */}
      <div className="space-y-6">
        {articles.length > 0 ? (
          articles.map((article: any) => (
            <Link key={article.id} href={`/forum/${article.id}`} className="block">
              <article className={`group relative bg-white border ${article.pinned ? 'border-2 border-primary/30' : 'border-gray-200'} rounded-[2.5rem] p-8 md:p-10 hover:shadow-2xl hover:-translate-y-1 transition-all duration-500 cursor-pointer overflow-hidden`}>
                {/* Background Image & Gradient */}
                <div className="absolute inset-0 z-0">
                  <img src={(article.imgs && article.imgs.length > 0) ? article.imgs[0] : "https://images.unsplash.com/photo-1555436169-20e93ea9a7ff?auto=format&fit=crop&q=80&w=2000"} alt="Thread Cover" className="w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-1000" />
                  <div className="absolute inset-0 bg-gradient-to-l from-transparent via-white/80 to-white"></div>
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
                    <h3 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors mb-4 font-display line-clamp-2">
                      {article.title}
                    </h3>
                    <p className="text-muted-foreground text-base leading-relaxed max-w-3xl line-clamp-2">
                      {article.content ? article.content.replace(/<[^>]*>?/gm, '').substring(0, 150) : ''}...
                    </p>
                  </div>
                  <div className="flex md:flex-col justify-between items-end md:w-32">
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
      <div className="mt-16 flex items-center justify-center gap-4">
        <button className="p-3 rounded-full border border-gray-200 hover:bg-primary hover:text-white transition-all">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <span className="w-10 h-10 flex items-center justify-center bg-primary text-white rounded-lg font-bold">1</span>
          <span className="w-10 h-10 flex items-center justify-center hover:bg-white rounded-lg cursor-pointer transition-colors">2</span>
          <span className="w-10 h-10 flex items-center justify-center hover:bg-white rounded-lg cursor-pointer transition-colors">3</span>
          <span className="px-2 text-muted-foreground">...</span>
          <span className="w-10 h-10 flex items-center justify-center hover:bg-white rounded-lg cursor-pointer transition-colors">12</span>
        </div>
        <button className="p-3 rounded-full border border-gray-200 hover:bg-primary hover:text-white transition-all">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
