'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
  deleteArticle,
  getUserArticles,
  getUserDebatePosts,
  getUserLikedArticles,
} from '@/app/actions/article';
import { getUserDebateHistory, type UserDebateMatch } from '@/app/actions/debate';
import { markAllAsRead, markAsRead } from '@/app/actions/notification';
import {
  getUserAvatarMetadata,
  getUserInfoById,
  updateDisplayName,
  updateUserAvatar,
} from '@/app/actions/user';
import { countArticleComments } from '@/utils/articleStats';
import { sanitizeUrl } from '@/utils/url';
import type { Article, Notification } from '@/types/supabase';
import {
  EditAvatarModal,
  NotificationsPanel,
  ViewSwitcher,
} from '@/components/dashboard/DashboardShared';
import { MemberDashboard } from '@/components/dashboard/MemberDashboard';
import { OfficialDashboard } from '@/components/dashboard/OfficialDashboard';
import {
  getRankInfo,
  type DashboardDebatePost,
  type DashboardUserData,
} from '@/components/dashboard/types';

function countGraphemes(text: string): number {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text)).length;
  }
  return Array.from(text).length;
}

export default function DashboardPage() {
  const params = useParams();
  const router = useRouter();
  const { targetUserId, hasInvalidRoute } = useMemo(() => {
    const rawParam = params?.id;
    if (!rawParam) {
      return { targetUserId: undefined, hasInvalidRoute: false };
    }
    const segments = Array.isArray(rawParam) ? rawParam : [rawParam];
    if (segments.length > 1) {
      return { targetUserId: undefined, hasInvalidRoute: true };
    }
    const first = segments[0];
    if (!first) {
      return { targetUserId: undefined, hasInvalidRoute: false };
    }
    try {
      const decoded = decodeURIComponent(first).trim();
      if (!decoded) {
        return { targetUserId: undefined, hasInvalidRoute: true };
      }
      return { targetUserId: decoded, hasInvalidRoute: false };
    } catch {
      return { targetUserId: undefined, hasInvalidRoute: true };
    }
  }, [params?.id]);

  const [view, setView] = useState<'dashboard' | 'notifications'>('dashboard');
  const [userData, setUserData] = useState<DashboardUserData | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [debatePosts, setDebatePosts] = useState<DashboardDebatePost[]>([]);
  const [debateHistory, setDebateHistory] = useState<UserDebateMatch[]>([]);
  const [likedArticles, setLikedArticles] = useState<Article[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [deletingArticleId, setDeletingArticleId] = useState<string | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);

  const [isEditAvatarModalOpen, setIsEditAvatarModalOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editAvatarType, setEditAvatarType] = useState<'character' | 'emoji' | 'google' | 'default'>('default');
  const [editAvatarValue, setEditAvatarValue] = useState('');
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const markingNotifIdsRef = useRef<Set<string>>(new Set());

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!isEditAvatarModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUpdatingAvatar) {
        setIsEditAvatarModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditAvatarModalOpen, isUpdatingAvatar]);

  useEffect(() => {
    if (hasInvalidRoute) {
      router.replace('/404');
      return;
    }

    let mounted = true;
    async function loadData() {
      setIsLoading(true);
      setLoadError(null);
      setUserData(null);
      setIsOwnProfile(false);
      setNotifications([]);
      setView('dashboard');
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        let finalUserId: string = targetUserId || '';
        let currentUserEmail = '';

        if (!finalUserId) {
          if (!user) {
            router.replace('/login');
            return;
          }
          finalUserId = user.id;
          currentUserEmail = user.email || '';
        }

        let profile = null;
        if (finalUserId) {
          profile = await getUserInfoById(finalUserId);
          if (profile?.user_id) {
            finalUserId = profile.user_id;
          }
        }

        if (!profile && targetUserId) {
          router.replace('/404');
          return;
        }

        const ownProfile = Boolean(user && user.id === finalUserId);
        const isOfficial = Boolean(profile?.is_official);
        const identifier = profile?.username || finalUserId;
        const likeIdentifiers = [profile?.username, finalUserId].filter(
          (v): v is string => Boolean(v)
        );

        const [
          userArticlesRes,
          userAvatarMeta,
          userDebatePosts,
          userDebateHistory,
          userLikedArticles,
          notifsRes,
        ] = await Promise.all([
          isOfficial ? getUserArticles(identifier, finalUserId) : Promise.resolve([]),
          finalUserId ? getUserAvatarMetadata(finalUserId) : Promise.resolve(null),
          getUserDebatePosts(identifier),
          finalUserId ? getUserDebateHistory(finalUserId) : Promise.resolve([]),
          getUserLikedArticles(likeIdentifiers),
          ownProfile
            ? supabase
                .from('notifications')
                .select('*')
                .eq('user_id', finalUserId)
                .order('created_at', { ascending: false })
                .limit(50)
            : Promise.resolve({ data: [] as Notification[] }),
        ]);

        if (!mounted) return;

        const userArticles = userArticlesRes as Article[];
        let totalViews = 0;
        let totalLikes = 0;
        let totalComments = 0;
        userArticles.forEach((a) => {
          totalViews += a.views || 0;
          totalLikes += a.likes?.length || 0;
          totalComments += countArticleComments(a.comments);
        });

        const rawAvatarType = userAvatarMeta?.avatar_type;
        const avatarType: DashboardUserData['avatarType'] =
          rawAvatarType === 'character' ||
          rawAvatarType === 'emoji' ||
          rawAvatarType === 'google' ||
          rawAvatarType === 'default'
            ? rawAvatarType
            : 'default';
        const avatarValue = userAvatarMeta?.avatar_value || '';
        const avatarUrl = sanitizeUrl(userAvatarMeta?.avatar_url, '');
        const elo = profile?.elo_rating || 1000;

        const rawInitialSource = String(
          profile?.display_name?.trim() ||
          profile?.username?.trim() ||
          currentUserEmail?.trim() ||
          'U'
        );
        const initialChar = (Array.from(rawInitialSource)[0] || 'U').toUpperCase();

        setIsOwnProfile(ownProfile);
        setUserData({
          userId: finalUserId,
          username: profile?.username,
          displayName: profile?.display_name || '',
          name: profile?.display_name || profile?.username || currentUserEmail?.split('@')[0] || 'User',
          role: isOfficial ? '官方帳號' : '一般帳號',
          isOfficial,
          initial: initialChar,
          avatarType,
          avatarValue,
          avatarUrl,
          hasGoogleAvatar: Boolean(avatarUrl),
          stats: {
            articles: userArticles.length,
            views: totalViews,
            likes: totalLikes,
            comments: totalComments,
            debateRank: getRankInfo(elo).name,
            debateElo: elo,
            wins: profile?.debate_wins || 0,
            losses: profile?.debate_losses || 0,
            draws: profile?.debate_draws || 0,
          },
        });

        const typedNotifsRes = notifsRes as { data: Notification[] | null; error?: unknown };
        if (typedNotifsRes?.error) {
          console.error('Error loading notifications:', typedNotifsRes.error);
        }

        setArticles(userArticles);
        setDebatePosts(userDebatePosts as DashboardDebatePost[]);
        setDebateHistory(userDebateHistory);
        setLikedArticles(userLikedArticles);
        setNotifications((typedNotifsRes?.data as Notification[]) || []);
      } catch (err: unknown) {
        console.error('Error loading dashboard data:', err);
        if (mounted) {
          setLoadError('載入個人儀表板資料失敗，請稍後再試');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    loadData();
    return () => {
      mounted = false;
    };
  }, [targetUserId, hasInvalidRoute, router]);

  const handleDeleteArticle = async (id: string) => {
    if (deletingArticleId) return;
    if (!confirm('確定要刪除這篇文章嗎？')) return;

    setDeletingArticleId(id);
    try {
      const res = await deleteArticle(id);
      if (res.error) {
        alert('刪除失敗：' + res.error);
        return;
      }

      const removed = articles.find((a) => a.id === id);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      setLikedArticles((prev) => prev.filter((a) => a.id !== id));
      if (removed) {
        setUserData((prev) =>
          prev
            ? {
                ...prev,
                stats: {
                  ...prev.stats,
                  articles: Math.max(0, prev.stats.articles - 1),
                  views: Math.max(0, prev.stats.views - (removed.views || 0)),
                  likes: Math.max(0, prev.stats.likes - (removed.likes?.length || 0)),
                  comments: Math.max(0, prev.stats.comments - countArticleComments(removed.comments)),
                },
              }
            : prev
        );
      }
    } catch (err) {
      console.error('Error deleting article:', err);
      alert('刪除文章時發生錯誤，請稍後再試');
    } finally {
      setDeletingArticleId(null);
    }
  };

  const handleShare = async (): Promise<boolean> => {
    const profileSlug = userData?.username || userData?.userId || '';
    const profileUrl = `${window.location.origin}/dashboard/${encodeURIComponent(profileSlug)}`;
    if (!navigator.clipboard?.writeText) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(profileUrl);
      return true;
    } catch {
      return false;
    }
  };

  const handleOpenEditAvatar = () => {
    if (!userData) return;
    setEditDisplayName(userData.displayName || userData.name || '');
    setEditAvatarType(userData.avatarType || 'default');
    setEditAvatarValue(userData.avatarValue || '');
    setIsEditAvatarModalOpen(true);
  };

  const handleUpdateDisplayName = async (nextName: string) => {
    const res = await updateDisplayName(nextName);
    if (res.error) {
      return { error: res.error };
    }
    return { success: true as const, displayName: res.displayName || nextName.trim() };
  };

  const handleSaveAvatar = async () => {
    if (!userData || isUpdatingAvatar) return;

    const trimmedDisplayName = editDisplayName.trim();
    if (!trimmedDisplayName || trimmedDisplayName.length > 30) {
      alert('顯示名稱長度須介於 1 到 30 個字元之間');
      return;
    }

    const trimmedValue = editAvatarValue.trim();
    if (editAvatarType === 'character' || editAvatarType === 'emoji') {
      if (countGraphemes(trimmedValue) !== 1) {
        alert('只能輸入一個非空白字元或單一 Emoji！');
        return;
      }
    }

    const displayNameChanged = trimmedDisplayName !== (userData.displayName || '').trim();
    const avatarChanged =
      editAvatarType !== userData.avatarType ||
      trimmedValue !== (userData.avatarValue || '').trim();

    if (!displayNameChanged && !avatarChanged) {
      setIsEditAvatarModalOpen(false);
      return;
    }

    setIsUpdatingAvatar(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        alert('登入狀態已失效，請重新登入');
        return;
      }

      if (displayNameChanged) {
        const nameRes = await handleUpdateDisplayName(trimmedDisplayName);
        if (nameRes.error) {
          alert('更新失敗：' + nameRes.error);
          return;
        }
      }

      if (avatarChanged) {
        const res = await updateUserAvatar(user.id, editAvatarType, trimmedValue);
        if (res.error) {
          alert('更新失敗：' + res.error);
          return;
        }
      }

      const nextInitial = (Array.from(trimmedDisplayName)[0] || userData.initial || 'U').toUpperCase();
      setUserData({
        ...userData,
        displayName: trimmedDisplayName,
        name: trimmedDisplayName,
        initial: nextInitial,
        avatarType: editAvatarType,
        avatarValue: trimmedValue,
      });
      setIsEditAvatarModalOpen(false);
      window.location.reload();
    } catch (err) {
      console.error('Error updating profile:', err);
      alert('更新個人資料時發生錯誤，請稍後再試');
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.read || markingNotifIdsRef.current.has(id)) return;

    markingNotifIdsRef.current.add(id);
    try {
      const ok = await markAsRead(id);
      if (ok) {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        window.dispatchEvent(new Event('mup:notifications-updated'));
      }
    } catch (err) {
      console.error('Error marking notification as read:', err);
    } finally {
      markingNotifIdsRef.current.delete(id);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (isMarkingRead) return;
    setIsMarkingRead(true);
    try {
      const ok = await markAllAsRead();
      if (ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        window.dispatchEvent(new Event('mup:notifications-updated'));
      } else {
        alert('標記已讀失敗，請稍後再試');
      }
    } finally {
      setIsMarkingRead(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-6 animate-pulse">
        <div className="h-44 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-28 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
          <div className="h-28 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
          <div className="h-28 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
          <div className="h-28 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
        </div>
        <div className="h-72 rounded-3xl bg-muted/60 dark:bg-zinc-900/60" />
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 text-muted-foreground font-medium">
        {loadError || '無法載入使用者資料'}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-16 space-y-6">
        {isOwnProfile && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ViewSwitcher view={view} onViewChange={setView} unreadCount={unreadCount} />
            <span className="text-xs font-semibold text-muted-foreground">
              {userData.isOfficial ? '官方帳號控制台' : '會員個人中心'}
            </span>
          </div>
        )}

        {view === 'notifications' && isOwnProfile ? (
          <NotificationsPanel
            notifications={notifications}
            isMarkingRead={isMarkingRead}
            onMarkAsRead={handleMarkNotificationRead}
            onMarkAllAsRead={handleMarkAllAsRead}
          />
        ) : userData.isOfficial ? (
          <OfficialDashboard
            userData={userData}
            isOwnProfile={isOwnProfile}
            articles={articles}
            debatePosts={debatePosts}
            debateHistory={debateHistory}
            likedArticles={likedArticles}
            onEditAvatar={handleOpenEditAvatar}
            onShare={handleShare}
            onDeleteArticle={handleDeleteArticle}
            deletingArticleId={deletingArticleId}
          />
        ) : (
          <MemberDashboard
            userData={userData}
            isOwnProfile={isOwnProfile}
            debatePosts={debatePosts}
            debateHistory={debateHistory}
            likedArticles={likedArticles}
            onEditAvatar={handleOpenEditAvatar}
            onShare={handleShare}
          />
        )}
      </div>

      <EditAvatarModal
        isOpen={isEditAvatarModalOpen}
        userData={userData}
        editDisplayName={editDisplayName}
        editAvatarType={editAvatarType}
        editAvatarValue={editAvatarValue}
        isUpdatingAvatar={isUpdatingAvatar}
        onChangeDisplayName={setEditDisplayName}
        onChangeType={setEditAvatarType}
        onChangeValue={setEditAvatarValue}
        onClose={() => !isUpdatingAvatar && setIsEditAvatarModalOpen(false)}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
