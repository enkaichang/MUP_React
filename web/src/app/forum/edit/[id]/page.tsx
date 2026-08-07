import ForumEditor from '@/components/ForumEditor';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';

export const metadata = {
  title: '編輯文章 | 數學無法黨',
  description: '編輯您的文章',
};

export default async function EditForumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase.from('users').select('is_official, username').eq('user_id', user.id).single();
  if (!profile?.is_official) {
    redirect('/forum');
  }

  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('id', id)
    .single();
    
  if (error || !data) {
    notFound();
  }
  
  const username = profile?.username || user.id;
  if (data.author !== username && data.author !== user.id) {
    redirect('/forum');
  }

  return <ForumEditor initialData={data} isEdit={true} articleId={id} />;
}
