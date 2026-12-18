'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { Notification } from '@/types/supabase'
import { sanitizeUrl } from '@/utils/url'

export async function getNotifications(limit: number = 20): Promise<Notification[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return [];

  const safeLimit = Math.min(Math.max(1, Math.floor(limit) || 20), 100);

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error || !data) {
    console.error('Error fetching notifications:', error);
    return [];
  }

  return data as Notification[];
}

export async function getUnreadCount(): Promise<number> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return 0;

  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('read', false);

  if (error) {
    console.error('Error fetching unread count:', error);
    return 0;
  }

  return count || 0;
}

export async function markAsRead(notificationId: string): Promise<boolean> {
  if (typeof notificationId !== 'string' || !notificationId.trim()) return false;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return false;

  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId)
    .eq('user_id', user.id);

  return !error;
}

export async function markAllAsRead(): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return false;

  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', user.id)
    .eq('read', false);

  return !error;
}

export async function createNotification(input: {
  userId: string;
  actorUserId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  actorUsername?: string | null;
}): Promise<void> {
  try {
    const userId = typeof input?.userId === 'string' ? input.userId.trim() : '';
    const actorUserId = typeof input?.actorUserId === 'string' ? input.actorUserId.trim() : '';
    const type = typeof input?.type === 'string' ? input.type.trim() : '';
    const title = typeof input?.title === 'string' ? input.title.trim() : '';

    if (!userId || !type || !title || userId === actorUserId) {
      return;
    }

    const body = typeof input.body === 'string' && input.body.trim() ? input.body.trim() : null;
    const rawLink = typeof input.link === 'string' ? input.link.trim() : '';
    const safeLink = rawLink ? sanitizeUrl(rawLink, '') || null : null;
    const actorUsername =
      typeof input.actorUsername === 'string' && input.actorUsername.trim()
        ? input.actorUsername.trim()
        : null;

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type,
      title,
      body,
      link: safeLink,
      actor_username: actorUsername,
    });

    if (error) {
      console.error('Error creating notification:', error);
    }
  } catch (err) {
    console.error('Unexpected error creating notification:', err);
  }
}
