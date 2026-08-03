import ForumEditor from '@/components/ForumEditor';

export const metadata = {
  title: '發布新文章 | 數學無法黨',
  description: '發表您的見解與公共政策討論',
};

export default function CreateForumPage() {
  return <ForumEditor isEdit={false} />;
}
