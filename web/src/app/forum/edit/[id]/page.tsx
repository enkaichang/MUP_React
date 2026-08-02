import ForumEditor from '@/components/ForumEditor';
import { notFound } from 'next/navigation';

export const metadata = {
  title: '編輯文章 | 數學無法黨',
  description: '編輯您的文章',
};

// Simulated fetch function for initial data
async function getArticleData(id: string) {
  // In a real app, this would be a database call or fetch to an API.
  // For now, we mock it.
  if (id === '1') {
    return {
      title: '第四區城市森林化計畫',
      content: '<h2>現狀分析</h2><p>目前的綠地覆蓋率不足...</p>',
      hashtags: ['社會議題', '環境'],
      news_quote: [
        { title: '都市熱島效應加劇', source: '環境新聞', url: 'https://example.com', snippet: '今年的平均氣溫再度創下新高...' }
      ]
    };
  }
  return null;
}

export default async function EditForumPage({ params }: { params: { id: string } }) {
  const data = await getArticleData(params.id);
  
  if (!data && params.id !== '1') {
    // We only mocked ID '1', otherwise show 404 for demonstration
    // notFound();
  }

  return <ForumEditor initialData={data || {}} isEdit={true} />;
}
