import ForumEditor from '@/components/ForumEditor';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';

export const metadata = {
  title: '發布新文章 | 數學無法黨',
  description: '發表您的見解與公共政策討論',
};

export default async function CreateForumPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase.from('users').select('is_official').eq('user_id', user.id).single();
  
  if (!profile?.is_official) {
    redirect('/forum');
  }

  return <ForumEditor isEdit={false} />;
}
