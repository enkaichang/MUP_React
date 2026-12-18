'use client';

import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  Eye,
  Heart,
  LayoutDashboard,
  MessageSquare,
  Pencil,
  ExternalLink,
} from 'lucide-react';
import type { Article, Notification } from '@/types/supabase';
import type { UserDebateMatch } from '@/app/actions/debate';
import { countArticleComments } from '@/utils/articleStats';
import { sanitizeUrl } from '@/utils/url';
import { DashboardDebatePost, DashboardUserData, toPlainExcerpt } from './types';

interface ProfileAvatarProps {
  userData: DashboardUserData;
  isOwnProfile: boolean;
  onEditClick: () => void;
  size?: 'md' | 'lg';
  ringClassName?: string;
}

export function ProfileAvatar({
  userData,
  isOwnProfile,
  onEditClick,
  size = 'lg',
  ringClassName = 'ring-4 ring-primary/15',
}: ProfileAvatarProps) {
  const sizeClass = size === 'lg' ? 'w-20 h-20 sm:w-24 sm:h-24 text-3xl sm:text-4xl' : 'w-16 h-16 text-2xl';

  return (
    <div
      className={`${sizeClass} shrink-0 bg-gradient-to-br from-primary to-secondary text-white rounded-full flex items-center justify-center font-black shadow-lg relative group overflow-hidden ${ringClassName}`}
    >
      {userData.avatarType === 'google' && userData.avatarUrl ? (
        <Image src={userData.avatarUrl} alt={userData.name} fill className="object-cover" />
      ) : userData.avatarType === 'character' || userData.avatarType === 'emoji' ? (
        <span>{userData.avatarValue}</span>
      ) : userData.avatarUrl && userData.avatarType === 'default' ? (
        <Image src={userData.avatarUrl} alt={userData.name} fill className="object-cover" />
      ) : (
        <span>{userData.initial}</span>
      )}
      {isOwnProfile && (
        <button
          type="button"
          onClick={onEditClick}
          aria-label="編輯頭像"
          className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity z-10"
        >
          <Pencil className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

interface ViewSwitcherProps {
  view: 'dashboard' | 'notifications';
  onViewChange: (view: 'dashboard' | 'notifications') => void;
  unreadCount: number;
}

export function ViewSwitcher({ view, onViewChange, unreadCount }: ViewSwitcherProps) {
  return (
    <div
      role="tablist"
      aria-label="個人頁面檢視切換"
      className="inline-flex items-center bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-1 rounded-full shadow-sm"
    >
      <button
        type="button"
        role="tab"
        aria-selected={view === 'dashboard'}
        onClick={() => onViewChange('dashboard')}
        className={`flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold transition-all ${
          view === 'dashboard'
            ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        <LayoutDashboard className="w-4 h-4" />
        <span>個人總覽</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={view === 'notifications'}
        onClick={() => onViewChange('notifications')}
        className={`flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-full text-sm font-bold transition-all ${
          view === 'notifications'
            ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        <Bell className="w-4 h-4" />
        <span>通知中心</span>
        {unreadCount > 0 && (
          <span
            className={`px-2 py-0.5 text-[11px] font-extrabold rounded-full ${
              view === 'notifications'
                ? 'bg-white/25 text-white dark:bg-slate-950/20 dark:text-slate-950'
                : 'bg-error text-white'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}

interface NotificationsPanelProps {
  notifications: Notification[];
  isMarkingRead: boolean;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
}

export function NotificationsPanel({
  notifications,
  isMarkingRead,
  onMarkAsRead,
  onMarkAllAsRead,
}: NotificationsPanelProps) {
  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-6 rounded-3xl shadow-sm">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </span>
            通知中心
          </h1>
          <p className="text-muted-foreground mt-1.5 text-sm">您的最新互動、回覆與辯論狀態通知。</p>
        </div>
        <button
          type="button"
          onClick={onMarkAllAsRead}
          disabled={isMarkingRead || notifications.every((n) => n.read)}
          className="bg-background dark:bg-[#161616] border border-gray-200 dark:border-gray-800 text-foreground hover:bg-muted dark:hover:bg-gray-800 transition-colors px-4 py-2 min-h-[44px] rounded-full text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
        >
          <CheckCheck className="w-4 h-4 text-primary" />
          {isMarkingRead ? '處理中...' : '全部標為已讀'}
        </button>
      </header>

      <div className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-4 sm:p-6 rounded-3xl shadow-sm">
        {notifications.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Bell className="w-14 h-14 mx-auto mb-4 opacity-30" />
            <p className="text-base font-bold text-foreground mb-1">目前沒有新通知</p>
            <p className="text-sm">參與討論或即時辯論後，通知會顯示在這裡。</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notif) => {
              const safeLink = notif.link ? sanitizeUrl(notif.link, '') : '';
              const inner = (
                <div
                  className={`flex items-start gap-4 p-4 rounded-2xl border transition-colors ${
                    notif.read
                      ? 'bg-gray-50/60 dark:bg-gray-900/20 border-transparent'
                      : 'bg-white dark:bg-[#161616] border-primary/25 dark:border-primary/20 shadow-sm'
                  } ${safeLink || !notif.read ? 'hover:border-primary/50' : ''}`}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      notif.read ? 'bg-gray-100 dark:bg-gray-800 text-muted-foreground' : 'bg-primary/10 text-primary'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {!notif.read && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                      <h4 className="text-sm font-bold text-foreground truncate">{notif.title}</h4>
                    </div>
                    {notif.body && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{notif.body}</p>}
                    <span className="text-[11px] text-muted-foreground mt-2 block">
                      {new Date(notif.created_at).toLocaleString()}
                    </span>
                  </div>
                  {safeLink && <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />}
                </div>
              );

              if (safeLink) {
                return (
                  <Link
                    key={notif.id}
                    href={safeLink}
                    onClick={() => {
                      if (!notif.read) onMarkAsRead(notif.id);
                    }}
                    className="block"
                  >
                    {inner}
                  </Link>
                );
              }

              if (!notif.read) {
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => onMarkAsRead(notif.id)}
                    className="block w-full text-left cursor-pointer"
                  >
                    {inner}
                  </button>
                );
              }

              return <div key={notif.id}>{inner}</div>;
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface EditAvatarModalProps {
  isOpen: boolean;
  userData: DashboardUserData;
  editDisplayName: string;
  editAvatarType: 'character' | 'emoji' | 'google' | 'default';
  editAvatarValue: string;
  isUpdatingAvatar: boolean;
  onChangeDisplayName: (v: string) => void;
  onChangeType: (t: 'character' | 'emoji' | 'google' | 'default') => void;
  onChangeValue: (v: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export function EditAvatarModal({
  isOpen,
  userData,
  editDisplayName,
  editAvatarType,
  editAvatarValue,
  isUpdatingAvatar,
  onChangeDisplayName,
  onChangeType,
  onChangeValue,
  onClose,
  onSave,
}: EditAvatarModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-avatar-modal-title"
        className="bg-background dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-200"
      >
        <h3 id="edit-avatar-modal-title" className="text-xl font-black text-foreground mb-4">
          編輯個人資料
        </h3>

        <div className="mb-4">
          <label htmlFor="edit-display-name" className="block text-xs font-bold text-muted-foreground mb-1.5">
            顯示名稱
          </label>
          <input
            id="edit-display-name"
            type="text"
            maxLength={30}
            value={editDisplayName}
            onChange={(e) => onChangeDisplayName(e.target.value)}
            placeholder="輸入顯示名稱（1-30 字）"
            className="w-full px-3.5 py-2 min-h-[44px] text-base sm:text-sm border border-gray-300 dark:border-zinc-700 rounded-2xl bg-transparent focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <p className="text-xs font-bold text-muted-foreground mb-2">頭像設定</p>
        <div className="space-y-3">
          <label className="flex items-center gap-3 p-3.5 border border-gray-200 dark:border-zinc-800 rounded-2xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
            <input
              type="radio"
              name="avatarType"
              value="default"
              checked={editAvatarType === 'default'}
              onChange={() => onChangeType('default')}
              className="text-primary focus:ring-primary"
            />
            <span className="font-semibold text-sm">預設（名字首字）</span>
          </label>

          <label className="flex items-center gap-3 p-3.5 border border-gray-200 dark:border-zinc-800 rounded-2xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
            <input
              type="radio"
              name="avatarType"
              value="character"
              checked={editAvatarType === 'character' || editAvatarType === 'emoji'}
              onChange={() => onChangeType('character')}
              className="text-primary focus:ring-primary"
            />
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-3">
              <span className="font-semibold text-sm whitespace-nowrap">單一字元 / Emoji</span>
              {(editAvatarType === 'character' || editAvatarType === 'emoji') && (
                <input
                  type="text"
                  value={editAvatarValue}
                  onChange={(e) => onChangeValue(e.target.value)}
                  placeholder="例：數"
                  className="w-24 px-2 py-1.5 min-h-[44px] text-base sm:text-sm text-center border border-gray-300 dark:border-zinc-700 rounded-xl bg-transparent"
                />
              )}
            </div>
          </label>

          {userData.hasGoogleAvatar && (
            <label className="flex items-center gap-3 p-3.5 border border-gray-200 dark:border-zinc-800 rounded-2xl cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
              <input
                type="radio"
                name="avatarType"
                value="google"
                checked={editAvatarType === 'google'}
                onChange={() => onChangeType('google')}
                className="text-primary focus:ring-primary"
              />
              <span className="font-semibold text-sm">Google 頭像</span>
              {userData.avatarUrl && (
                <div className="ml-auto w-8 h-8 rounded-full overflow-hidden">
                  <Image src={userData.avatarUrl} alt="Google Avatar" width={32} height={32} />
                </div>
              )}
            </label>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[44px] text-sm font-bold text-muted-foreground hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
            disabled={isUpdatingAvatar}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-5 py-2 min-h-[44px] text-sm font-bold bg-primary text-white dark:text-slate-950 hover:bg-primary/90 rounded-xl transition-colors flex items-center gap-2"
            disabled={isUpdatingAvatar}
          >
            {isUpdatingAvatar ? '儲存中...' : '儲存'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DebatePostCard({ post }: { post: DashboardDebatePost }) {
  const stanceLabel = post.stance === 'pro' ? '正方' : post.stance === 'con' ? '反方' : '觀點';
  const stanceStyle =
    post.stance === 'pro'
      ? 'bg-primary/10 text-primary border-primary/25'
      : post.stance === 'con'
        ? 'bg-error/10 text-error border-error/25'
        : 'bg-gray-100 dark:bg-gray-800 text-muted-foreground border-gray-200 dark:border-gray-700';

  return (
    <Link href={`/debate/async/${post.article_id}`} className="block">
      <article className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm hover:shadow-md hover:border-primary/40 transition-all group">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${stanceStyle}`}>
              {stanceLabel}
            </span>
            <span className="text-xs text-muted-foreground">{new Date(post.created_at).toLocaleDateString()}</span>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <Heart className="w-3.5 h-3.5 fill-current" />
            {Array.isArray(post.liked_by_users) ? post.liked_by_users.length : 0}
          </span>
        </div>
        <h3 className="text-lg font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">
          {post.title}
        </h3>
        <p className="text-sm text-muted-foreground mb-4 line-clamp-2 break-words">
          {toPlainExcerpt(post.content, 120)}
        </p>
        <div className="text-xs text-muted-foreground font-medium truncate pt-3 border-t border-gray-100 dark:border-gray-800/80">
          議題來源：{post.article_title || '論壇文章'}
        </div>
      </article>
    </Link>
  );
}

export function LikedArticleCard({ article }: { article: Article }) {
  return (
    <Link href={`/forum/${article.id}`} className="block">
      <article className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm hover:shadow-md hover:border-primary/40 transition-all group">
        <div className="flex items-center justify-between gap-2 mb-2.5 text-xs text-muted-foreground">
          <span className="font-semibold text-primary">@{article.author || '官方編輯'}</span>
          <span>{new Date(article.date).toLocaleDateString()}</span>
        </div>
        <h3 className="text-lg font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">
          {article.title}
        </h3>
        <p className="text-sm text-muted-foreground mb-4 line-clamp-2 break-words">
          {article.ai_summary || toPlainExcerpt(article.content, 110)}
        </p>
        <div className="flex items-center gap-5 text-xs font-semibold text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            {article.views || 0}
          </span>
          <span className="flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            {countArticleComments(article.comments)}
          </span>
          <span className="flex items-center gap-1.5 text-primary">
            <Heart className="w-3.5 h-3.5 fill-current" />
            {article.likes?.length || 0}
          </span>
        </div>
      </article>
    </Link>
  );
}

export function MatchHistoryCard({
  match,
  isOwnProfile,
}: {
  match: UserDebateMatch;
  isOwnProfile: boolean;
}) {
  const badgeMap: Record<UserDebateMatch['result'], { label: string; style: string }> = {
    win: { label: '勝出', style: 'bg-success/15 text-success border-success/25' },
    loss: { label: '落敗', style: 'bg-muted text-muted-foreground border-gray-200 dark:border-gray-700' },
    draw: { label: '平手', style: 'bg-secondary/15 text-foreground border-secondary/30' },
    active: { label: '進行中', style: 'bg-primary/15 text-primary border-primary/25' },
    pending: { label: '待評審', style: 'bg-gray-100 dark:bg-gray-800 text-muted-foreground border-gray-200 dark:border-gray-700' },
  };
  const badge = badgeMap[match.result];
  const href = isOwnProfile || match.status === 'active' ? `/debate/${match.id}` : `/debate/spectate/${match.id}`;

  return (
    <Link href={href} className="block">
      <article className="bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 p-5 sm:p-6 rounded-3xl shadow-sm hover:shadow-md hover:border-primary/40 transition-all group">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${badge.style}`}>
              {badge.label}
            </span>
            <span
              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${
                match.userStance === 'pro'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-error/10 text-error'
              }`}
            >
              {match.userStance === 'pro' ? '執正方' : '執反方'}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">
            {new Date(match.createdAt).toLocaleDateString()}
          </span>
        </div>
        <h3 className="text-lg font-bold text-foreground mb-2 group-hover:text-primary transition-colors break-words">
          {match.title}
        </h3>
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-gray-100 dark:border-gray-800/80">
          <span className="font-medium truncate">對手：@{match.opponentUsername}</span>
          <span className="font-bold text-primary shrink-0 flex items-center gap-1">
            查看對局
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </article>
    </Link>
  );
}
