import { getArticle } from '@/app/actions/article';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { ArticleInteractions } from '@/components/ArticleInteractions';
import { ArticlePoll } from '@/components/ArticlePoll';
import { ChevronLeft, Clock, ChevronRight, Pencil } from 'lucide-react';
import Link from 'next/link';
import { getAllUsers } from '@/app/actions/user';
import { createClient } from '@/utils/supabase/server';
import { SanitizedContent } from '@/components/SanitizedContent';
import { ArticleNewsQuote } from '@/components/ArticleNewsQuote';
import { sanitizeUrl } from '@/utils/url';
import type { AsyncDebate } from '@/types/supabase';

type AsyncDebateWithBg = AsyncDebate & { bg_image?: string };

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeImageSrc(src?: string | null): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  return sanitizeUrl(trimmed, '');
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = await getArticle(id);

  if (!article) {
    notFound();
  }

  const supabase = await createClient();
  const { data: { user: currentUser } } = await supabase.auth.getUser();

  let currentUsername = currentUser?.id;
  let isOfficialAuthor = false;
  if (currentUser) {
    const { data: currentProfile } = await supabase
      .from('users')
      .select('username, is_official')
      .eq('user_id', currentUser.id)
      .single();
    if (currentProfile?.username) currentUsername = currentProfile.username;
    const isAuthor = article.author === currentUsername || article.author === currentUser.id;
    isOfficialAuthor = Boolean(currentProfile?.is_official && isAuthor);
  }

  const referencedAuthors = new Set<string>();
  if (article.author) referencedAuthors.add(article.author);
  for (const comment of article.comments || []) {
    if (comment.author) referencedAuthors.add(comment.author);
    for (const reply of comment.replies || []) {
      if (reply.author) referencedAuthors.add(reply.author);
    }
  }
  if (currentUser?.id) referencedAuthors.add(currentUser.id);
  if (currentUsername) referencedAuthors.add(currentUsername);

  const users = referencedAuthors.size > 0 ? await getAllUsers() : [];
  const userMap = users.reduce((acc, user) => {
    const displayName = user.display_name || user.username || '匿名使用者';
    if (user.user_id && referencedAuthors.has(user.user_id)) {
      acc[user.user_id] = displayName;
    }
    if (user.username && referencedAuthors.has(user.username)) {
      acc[user.username] = displayName;
    }
    return acc;
  }, {} as Record<string, string>);

  let formattedDate = '未知時間';
  try {
    const d = new Date(article.date);
    if (!isNaN(d.getTime())) {
      formattedDate = format(d, 'PPP p', { locale: zhTW });
    }
  } catch {
    // Ignore error
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-6 md:px-12 py-16 relative">
      {/* Global Vignette Background */}

      <div className="flex flex-wrap items-center justify-between gap-4 mb-12">
        <Link href="/forum" className="group inline-flex items-center gap-3 min-h-[44px] py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground transition-colors">
          <div className="w-11 h-11 flex items-center justify-center rounded-full border border-gray-200 dark:border-gray-800 group-hover:bg-primary group-hover:text-white dark:group-hover:text-slate-950 group-hover:border-transparent transition-all duration-300">
            <ChevronLeft className="w-4 h-4" />
          </div>
          返回論壇
        </Link>
        {isOfficialAuthor && (
          <Link
            href={`/forum/edit/${article.id}`}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold hover:bg-primary/20 transition-colors"
          >
            <Pencil className="w-4 h-4" />
            <span>編輯文章</span>
          </Link>
        )}
      </div>

      <article className="relative bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] p-5 sm:p-8 md:p-12 lg:p-16 shadow-2xl overflow-hidden group">
        {/* Background Gradient / Decoration */}
        <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none"></div>

        <header className="relative z-10 mb-12">
          <div className="flex items-center gap-3 mb-8">
             <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
             <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 議題詳情</span>
          </div>
          
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-8 leading-[1.15] tracking-tighter font-display break-words min-w-0">
            {article.title}
          </h1>
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-gray-100 dark:border-gray-800 pb-8">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              {article.hashtags && article.hashtags.length > 0 ? (
                article.hashtags.map((tag) => (
                  <span key={tag} className="px-4 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-full text-[10px] font-bold uppercase tracking-widest break-words max-w-full">
                    #{tag}
                  </span>
                ))
              ) : (
                <span className="px-4 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-full text-[10px] font-bold uppercase tracking-widest">
                  綜合討論
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center text-[11px] font-bold uppercase tracking-widest text-muted-foreground gap-x-4 gap-y-2">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 shrink-0" />
                <time dateTime={article.date}>{formattedDate}</time>
              </div>
              <span>•</span>
              <span>觀看次數：{article.views || 0}</span>
              {article.async_debate && (
                <>
                  <span>•</span>
                  <a href="#async-debate" className="inline-flex items-center min-h-[44px] text-primary hover:underline transition-all hover:opacity-80">參與非同步辯論</a>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="relative z-10">
          {article.ai_summary && (
            <div className="bg-primary/5 border border-primary/10 rounded-3xl p-5 sm:p-6 md:p-8 mb-12">
              <h3 className="text-primary font-bold mb-4 flex items-center gap-3 text-[11px] tracking-[0.2em] uppercase">
                <span className="bg-primary text-white dark:text-slate-950 text-[10px] px-2 py-0.5 rounded font-black tracking-widest">AI</span>
                重點摘要
              </h3>
              <p className="text-foreground/80 text-base md:text-lg leading-relaxed font-medium break-words">
                {article.ai_summary}
              </p>
            </div>
          )}

          <div className="prose dark:prose-invert prose-lg md:prose-xl max-w-none mb-16 
            prose-headings:font-display prose-headings:tracking-tighter prose-headings:text-foreground 
            prose-h1:text-4xl prose-h2:text-3xl prose-h3:text-2xl 
            prose-p:text-foreground/80 prose-p:leading-[1.8] prose-p:font-medium
            prose-a:text-primary prose-a:font-semibold prose-a:decoration-primary/30 hover:prose-a:decoration-primary prose-a:underline-offset-4 prose-a:transition-all
            prose-strong:text-foreground prose-strong:font-bold 
            prose-blockquote:border-l-4 prose-blockquote:border-primary prose-blockquote:bg-primary/5 prose-blockquote:py-4 prose-blockquote:px-6 prose-blockquote:rounded-r-2xl prose-blockquote:font-medium prose-blockquote:not-italic prose-blockquote:text-foreground/90
            prose-ul:list-disc prose-ol:list-decimal prose-li:marker:text-primary/70
            prose-img:max-w-full prose-img:h-auto prose-img:mx-auto prose-img:!rounded-[2.5rem] prose-img:!shadow-2xl prose-img:!border-none prose-img:!outline-none prose-img:!my-12
            prose-hr:border-gray-100 dark:prose-hr:border-gray-800
            prose-table:w-full prose-table:border-collapse prose-table:text-sm
            prose-thead:bg-primary/10 prose-thead:text-primary
            prose-th:border prose-th:border-gray-200 prose-th:px-4 prose-th:py-2.5 prose-th:font-bold prose-th:text-left prose-th:text-foreground
            prose-td:border prose-td:border-gray-200 prose-td:px-4 prose-td:py-2.5 prose-td:text-foreground/80
            prose-tr:even:bg-gray-50 dark:prose-tr:even:bg-gray-800/30 dark:prose-th:border-gray-700 dark:prose-td:border-gray-700">
            <SanitizedContent content={article.content || ''} />
          </div>

          {article.news_quote && article.news_quote.length > 0 && (
            <ArticleNewsQuote quotes={article.news_quote} />
          )}

          {article.poll?.options && article.poll.options.length > 0 && (
            <ArticlePoll
              articleId={article.id}
              initialPoll={article.poll}
              currentUserId={currentUsername}
            />
          )}

          {article.async_debate && (() => {
            const safeBgImage = sanitizeImageSrc((article.async_debate as AsyncDebateWithBg).bg_image);
            return (
            <Link href={`/debate/async/${article.id}`} id="async-debate" className="block mt-16 group relative bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-3xl p-6 md:p-8 shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all duration-500 overflow-hidden cursor-pointer">
              {/* Background Image & Gradient */}
              <div className="absolute inset-0 z-0 pointer-events-none">
                {safeBgImage ? (
                  <>
                    <img src={safeBgImage} alt="" className="w-full h-full object-cover opacity-30 dark:opacity-20 group-hover:scale-105 transition-transform duration-1000" />
                    <div className="absolute inset-0 bg-gradient-to-r from-white via-white/90 to-transparent dark:from-[#111111] dark:via-[#111111]/90"></div>
                  </>
                ) : (
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_right,_var(--color-primary)_0%,_transparent_70%)] opacity-10 dark:opacity-20 group-hover:scale-105 transition-transform duration-1000"></div>
                )}
              </div>

              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></div>
                    <span className="text-[9px] font-bold tracking-[0.2em] text-muted-foreground uppercase">/ 非同步辯論</span>
                  </div>
                  <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-3 font-display tracking-tight group-hover:text-primary transition-colors break-words">
                    {article.async_debate.title}
                  </h2>
                  <div className="text-sm text-foreground/80 leading-relaxed font-medium line-clamp-1 md:line-clamp-2 mb-4 break-words">
                    {article.async_debate.background}
                  </div>
                  <span className="inline-block px-3 py-1 bg-primary/10 text-primary rounded-full text-[10px] font-bold uppercase tracking-widest border border-primary/20">
                    參與辯論
                  </span>
                </div>
                
                <div className="flex-shrink-0 hidden md:flex">
                  <div className="w-12 h-12 rounded-full bg-primary text-white dark:text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:shadow-primary/40 transition-all">
                    <ChevronRight className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </Link>
            );
          })()}

          <div className="pt-10 border-t border-gray-100 dark:border-gray-800">
            <ArticleInteractions 
              articleId={article.id} 
              initialLikesCount={Array.isArray(article.likes) ? article.likes.length : 0}
              initialIsLiked={
                Array.isArray(article.likes) &&
                Boolean(
                  (currentUsername && article.likes.includes(currentUsername)) ||
                  (currentUser?.id && article.likes.includes(currentUser.id))
                )
              }
              initialComments={article.comments || []}
              userMap={userMap}
              currentUserId={currentUsername}
            />
          </div>
        </div>
      </article>
    </div>
  );
}
