import ForumAiSummary from '@/components/ForumAiSummary';

export const metadata = {
  title: 'AI 時事分析 | 數學無法黨',
  description: '發表新話題，AI將平衡各方媒體立場為您提供理性的時事分析報告',
};

export default function ForumAiSummaryPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-black">
      <ForumAiSummary />
    </div>
  );
}
