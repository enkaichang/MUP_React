import { getArticle } from '@/app/actions/article';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { ArticleInteractions } from '@/components/ArticleInteractions';
import { ArrowLeft, Clock } from 'lucide-react';
import Link from 'next/link';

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
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Link href="/forum" className="inline-flex items-center text-sm text-gray-500 hover:text-gray-900 mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" />
        返回論壇
      </Link>

      <article className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 md:p-8">
        <header className="mb-8">
          <div className="flex flex-wrap gap-2 mb-4">
            {article.hashtags?.map((tag) => (
              <span key={tag} className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-xs font-medium border border-blue-100">
                #{tag}
              </span>
            ))}
          </div>
          
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 leading-tight">
            {article.title}
          </h1>
          
          <div className="flex items-center text-sm text-gray-500 gap-4 border-b border-gray-100 pb-6">
            <div className="flex items-center gap-1">
              <Clock className="w-4 h-4" />
              <time dateTime={article.date}>{formattedDate}</time>
            </div>
            <span>•</span>
            <span>觀看次數：{article.views || 0}</span>
          </div>
        </header>

        {article.ai_summary && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-4 mb-8">
            <h3 className="text-indigo-900 font-semibold mb-2 flex items-center gap-2">
              <span className="bg-indigo-200 text-indigo-800 text-[10px] px-2 py-0.5 rounded font-bold">AI</span>
              重點摘要
            </h3>
            <p className="text-indigo-800 text-sm leading-relaxed">
              {article.ai_summary}
            </p>
          </div>
        )}

        <div className="prose prose-lg prose-blue max-w-none text-gray-800">
          {/* If the content is HTML, we need dangerouslySetInnerHTML. 
              The original python project seems to store rich text/HTML. */}
          <div dangerouslySetInnerHTML={{ __html: article.content || '' }} />
        </div>

        {article.imgs && article.imgs.length > 0 && (
          <div className="mt-8 grid gap-4 grid-cols-1 sm:grid-cols-2">
            {article.imgs.map((img, idx) => (
              <div key={idx} className="relative rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img 
                  src={img} 
                  alt={`Article image ${idx + 1}`} 
                  className="w-full h-auto object-cover max-h-96"
                />
              </div>
            ))}
          </div>
        )}

        <ArticleInteractions 
          articleId={article.id} 
          initialLikesCount={Array.isArray(article.likes) ? article.likes.length : 0} 
          initialComments={article.comments || []}
        />
      </article>
    </div>
  );
}
