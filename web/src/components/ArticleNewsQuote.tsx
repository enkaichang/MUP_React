import { Newspaper, ExternalLink, ChevronDown } from 'lucide-react';
import { NewsQuote } from '@/types/supabase';
import { sanitizeUrl } from '@/utils/url';

export function ArticleNewsQuote({ quotes }: { quotes: NewsQuote[] }) {
  if (!quotes || quotes.length === 0) return null;
  
  return (
    <details className="group bg-primary/5 border border-primary/20 rounded-2xl p-4 shadow-sm mb-8 w-full transition-all">
      <summary className="flex justify-between items-center font-bold cursor-pointer list-none text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
        <div className="flex items-center gap-2">
          <Newspaper className="w-5 h-5" />
          <span>引用外部文章 ({quotes.length})</span>
        </div>
        <ChevronDown className="w-5 h-5 transition-transform duration-300 group-open:rotate-180" />
      </summary>
      <div className="mt-4 flex flex-col gap-4 w-full">
        {quotes.map((nq, i) => {
          const safeUrl = sanitizeUrl(nq.url);
          return (
          <div key={i} className="p-5 md:p-6 bg-primary/10 border border-primary/20 rounded-2xl shadow-sm relative overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-primary mb-3">
              <Newspaper className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-wider">引用外部新聞</span>
              {nq.source && (
                <span className="text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded-full font-bold break-words max-w-full">
                  {nq.source}
                </span>
              )}
            </div>
            <h4 className="text-base md:text-lg font-bold text-foreground mb-2 break-words">{nq.title}</h4>
            {nq.snippet && (
              <blockquote className="pl-4 border-l-4 border-primary text-sm text-muted-foreground italic mb-4 leading-relaxed bg-primary/5 py-2 pr-4 rounded-r-md break-words">
                &ldquo;{nq.snippet}&rdquo;
              </blockquote>
            )}
            {safeUrl !== '#' && (
              <div className="flex justify-end mt-2">
                <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] text-[10px] font-bold text-primary border border-primary/30 px-4 py-2 rounded-xl hover:bg-primary/20 transition-all gap-1">
                  閱讀完整新聞 <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            )}
          </div>
          );
        })}
      </div>
    </details>
  );
}
