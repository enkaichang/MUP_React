-- ============================================================================
-- 清空業務資料表（保留帳號資料 auth.users 與 public.users，以及資料表結構、索引、View 與 RLS 政策）
-- 警告：此操作不可逆，執行前請確認已備份重要資料！
-- 使用方式：在 Supabase SQL Editor 中手動執行，切勿放入 migrations 資料夾。
-- ============================================================================

BEGIN;

TRUNCATE TABLE
  public.debate_spectator_votes,
  public.debate_judgments,
  public.debate_messages,
  public.debate_rooms,
  public.matchmaking_queue,
  public.async_debate_posts,
  public.notifications,
  public.articles
RESTART IDENTITY CASCADE;

COMMIT;
