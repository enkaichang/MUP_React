import ForumEditor from '@/components/ForumEditor';
import { notFound } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';

export const metadata = {
  title: '編輯文章 | 數學無法黨',
  description: '編輯您的文章',
};

export default async function EditForumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('id', id)
    .single();
    
  if (error || !data) {
    notFound();
  }

  return <ForumEditor initialData={data} isEdit={true} articleId={id} />;
}
