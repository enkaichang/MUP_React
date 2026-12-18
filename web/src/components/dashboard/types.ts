import type { AsyncDebatePost } from '@/types/supabase';

export type DashboardDebatePost = AsyncDebatePost & { article_title?: string };

export interface DashboardUserData {
  userId: string;
  username?: string;
  displayName?: string;
  name: string;
  role: string;
  isOfficial: boolean;
  initial: string;
  avatarType: 'character' | 'emoji' | 'google' | 'default';
  avatarValue: string;
  avatarUrl: string;
  hasGoogleAvatar: boolean;
  stats: {
    articles: number;
    views: number;
    likes: number;
    comments: number;
    debateRank: string;
    debateElo: number;
    wins: number;
    losses: number;
    draws: number;
  };
}

export interface RankInfo {
  name: string;
  prevThreshold: number;
  nextThreshold: number | null;
  progressPercent: number;
}

export function getRankInfo(elo: number): RankInfo {
  if (elo >= 1800) {
    return {
      name: '倚天答辯',
      prevThreshold: 1800,
      nextThreshold: null,
      progressPercent: 100,
    };
  }
  if (elo >= 1600) {
    return {
      name: '無敵垃圾桶',
      prevThreshold: 1600,
      nextThreshold: 1800,
      progressPercent: Math.min(100, Math.max(0, Math.round(((elo - 1600) / 200) * 100))),
    };
  }
  if (elo >= 1400) {
    return {
      name: '主席的暫停',
      prevThreshold: 1400,
      nextThreshold: 1600,
      progressPercent: Math.min(100, Math.max(0, Math.round(((elo - 1400) / 200) * 100))),
    };
  }
  if (elo >= 1200) {
    return {
      name: '禿子的月亮',
      prevThreshold: 1200,
      nextThreshold: 1400,
      progressPercent: Math.min(100, Math.max(0, Math.round(((elo - 1200) / 200) * 100))),
    };
  }
  const prev = 1000;
  const next = 1200;
  return {
    name: '拍桌有用嗎',
    prevThreshold: prev,
    nextThreshold: next,
    progressPercent: Math.min(100, Math.max(0, Math.round(((elo - prev) / (next - prev)) * 100))),
  };
}

export function toPlainExcerpt(raw: string | null | undefined, maxLen = 120): string {
  if (!raw) return '';
  const stripped = raw.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  if (stripped.length <= maxLen) return stripped;
  return `${stripped.slice(0, maxLen)}...`;
}
