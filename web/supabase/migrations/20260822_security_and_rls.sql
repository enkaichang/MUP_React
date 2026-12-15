-- ==============================================================================
-- 數學無法黨 (MUP) - Supabase 資安強化與 Row Level Security (RLS) 遷移腳本 (相容 text/uuid 型別)
-- 執行方式：請至 Supabase Dashboard -> SQL Editor 貼上本腳本並執行 (Run)
-- ==============================================================================

-- 1. 移除 public.users 中不安全或過時的 plaintext password 欄位
ALTER TABLE IF EXISTS public.users DROP COLUMN IF EXISTS password;

-- ==============================================================================
-- 2. 啟用所有資料表的 Row Level Security (RLS)
-- ==============================================================================
ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.debate_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.debate_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.debate_judgments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.matchmaking_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.async_debate_posts ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 3. 設定 public.users 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "users_select_policy" ON public.users;
DROP POLICY IF EXISTS "users_insert_policy" ON public.users;
DROP POLICY IF EXISTS "users_update_policy" ON public.users;
DROP POLICY IF EXISTS "users_delete_policy" ON public.users;

-- 僅限本人或 service_role 讀取完整 public.users（含 email）；公開資料請透過 public.public_profiles 存取
CREATE POLICY "users_select_policy" ON public.users
  FOR SELECT
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- 只有登入者可新增自己的 profile 或由 service_role 寫入
CREATE POLICY "users_insert_policy" ON public.users
  FOR INSERT
  WITH CHECK ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- 登入者可更新自己的個人資料，service_role 可全權更新
CREATE POLICY "users_update_policy" ON public.users
  FOR UPDATE
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role')
  WITH CHECK ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- 僅限管理者/後端服務可刪除用戶
CREATE POLICY "users_delete_policy" ON public.users
  FOR DELETE
  USING ((select auth.role()) = 'service_role');

-- 防止一般使用者透過前端 API 竄改 is_official、role、elo_rating 等特權欄位
CREATE OR REPLACE FUNCTION public.protect_user_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF (COALESCE((select auth.role()), '') <> 'service_role') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_official := false;
      NEW.role := 'user';
      NEW.elo_rating := 1000;
      NEW.debate_wins := 0;
      NEW.debate_losses := 0;
      NEW.debate_draws := 0;
    ELSE
      NEW.is_official := OLD.is_official;
      NEW.role := OLD.role;
      NEW.elo_rating := OLD.elo_rating;
      NEW.debate_wins := OLD.debate_wins;
      NEW.debate_losses := OLD.debate_losses;
      NEW.debate_draws := OLD.debate_draws;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_user_fields ON public.users;
CREATE TRIGGER trg_protect_user_fields
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.protect_user_privileged_fields();

-- 建立公開使用者資料檢視表（排除 email 與 role 等敏感欄位）
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  user_id,
  username,
  display_name,
  is_official,
  elo_rating,
  debate_wins,
  debate_losses,
  debate_draws
FROM public.users;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- ==============================================================================
-- 4. 設定 public.articles 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "articles_select_policy" ON public.articles;
DROP POLICY IF EXISTS "articles_insert_policy" ON public.articles;
DROP POLICY IF EXISTS "articles_update_policy" ON public.articles;
DROP POLICY IF EXISTS "articles_delete_policy" ON public.articles;

CREATE POLICY "articles_select_policy" ON public.articles
  FOR SELECT
  USING (COALESCE(disabled, false) = false OR (select auth.role()) = 'service_role');

CREATE POLICY "articles_insert_policy" ON public.articles
  FOR INSERT
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "articles_update_policy" ON public.articles
  FOR UPDATE
  USING ((select auth.role()) = 'service_role')
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "articles_delete_policy" ON public.articles
  FOR DELETE
  USING ((select auth.role()) = 'service_role');

-- ==============================================================================
-- 5. 設定 public.debate_rooms 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "debate_rooms_select_policy" ON public.debate_rooms;
DROP POLICY IF EXISTS "debate_rooms_insert_policy" ON public.debate_rooms;
DROP POLICY IF EXISTS "debate_rooms_update_policy" ON public.debate_rooms;
DROP POLICY IF EXISTS "debate_rooms_delete_policy" ON public.debate_rooms;

CREATE POLICY "debate_rooms_select_policy" ON public.debate_rooms
  FOR SELECT
  USING (
    visibility = 'public'
    OR (select auth.uid())::text = pro_user_id::text
    OR (select auth.uid())::text = con_user_id::text
    OR (select auth.role()) = 'service_role'
  );

CREATE POLICY "debate_rooms_insert_policy" ON public.debate_rooms
  FOR INSERT
  WITH CHECK ((select auth.role()) = 'authenticated' OR (select auth.role()) = 'service_role');

CREATE POLICY "debate_rooms_update_policy" ON public.debate_rooms
  FOR UPDATE
  USING ((select auth.role()) = 'service_role')
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "debate_rooms_delete_policy" ON public.debate_rooms
  FOR DELETE
  USING ((select auth.role()) = 'service_role');

-- ==============================================================================
-- 6. 設定 public.debate_messages 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "debate_messages_select_policy" ON public.debate_messages;
DROP POLICY IF EXISTS "debate_messages_insert_policy" ON public.debate_messages;
DROP POLICY IF EXISTS "debate_messages_update_policy" ON public.debate_messages;
DROP POLICY IF EXISTS "debate_messages_delete_policy" ON public.debate_messages;

CREATE POLICY "debate_messages_select_policy" ON public.debate_messages
  FOR SELECT
  USING (
    (select auth.role()) = 'service_role'
    OR EXISTS (
      SELECT 1
      FROM public.debate_rooms r
      WHERE r.id = room_id
        AND (
          r.visibility = 'public'
          OR (select auth.uid())::text = r.pro_user_id::text
          OR (select auth.uid())::text = r.con_user_id::text
        )
    )
  );

CREATE POLICY "debate_messages_insert_policy" ON public.debate_messages
  FOR INSERT
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "debate_messages_update_policy" ON public.debate_messages
  FOR UPDATE
  USING ((select auth.role()) = 'service_role');

CREATE POLICY "debate_messages_delete_policy" ON public.debate_messages
  FOR DELETE
  USING ((select auth.role()) = 'service_role');

-- ==============================================================================
-- 7. 設定 public.debate_judgments 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "debate_judgments_select_policy" ON public.debate_judgments;
DROP POLICY IF EXISTS "debate_judgments_insert_policy" ON public.debate_judgments;
DROP POLICY IF EXISTS "debate_judgments_update_policy" ON public.debate_judgments;

CREATE POLICY "debate_judgments_select_policy" ON public.debate_judgments
  FOR SELECT
  USING (true);

CREATE POLICY "debate_judgments_insert_policy" ON public.debate_judgments
  FOR INSERT
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "debate_judgments_update_policy" ON public.debate_judgments
  FOR UPDATE
  USING ((select auth.role()) = 'service_role')
  WITH CHECK ((select auth.role()) = 'service_role');

-- ==============================================================================
-- 8. 設定 public.matchmaking_queue 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "matchmaking_queue_all_policy" ON public.matchmaking_queue;

CREATE POLICY "matchmaking_queue_all_policy" ON public.matchmaking_queue
  FOR ALL
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role')
  WITH CHECK ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- ==============================================================================
-- 9. 設定 public.notifications 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "notifications_select_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_delete_policy" ON public.notifications;

CREATE POLICY "notifications_select_policy" ON public.notifications
  FOR SELECT
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

CREATE POLICY "notifications_insert_policy" ON public.notifications
  FOR INSERT
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "notifications_update_policy" ON public.notifications
  FOR UPDATE
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role')
  WITH CHECK ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

CREATE POLICY "notifications_delete_policy" ON public.notifications
  FOR DELETE
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- ==============================================================================
-- 10. 設定 public.async_debate_posts 安全原則
-- ==============================================================================
DROP POLICY IF EXISTS "async_debate_posts_select_policy" ON public.async_debate_posts;
DROP POLICY IF EXISTS "async_debate_posts_insert_policy" ON public.async_debate_posts;
DROP POLICY IF EXISTS "async_debate_posts_update_policy" ON public.async_debate_posts;
DROP POLICY IF EXISTS "async_debate_posts_delete_policy" ON public.async_debate_posts;

CREATE POLICY "async_debate_posts_select_policy" ON public.async_debate_posts
  FOR SELECT
  USING (true);

CREATE POLICY "async_debate_posts_insert_policy" ON public.async_debate_posts
  FOR INSERT
  WITH CHECK ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

CREATE POLICY "async_debate_posts_update_policy" ON public.async_debate_posts
  FOR UPDATE
  USING ((select auth.role()) = 'service_role')
  WITH CHECK ((select auth.role()) = 'service_role');

CREATE POLICY "async_debate_posts_delete_policy" ON public.async_debate_posts
  FOR DELETE
  USING ((select auth.uid())::text = user_id::text OR (select auth.role()) = 'service_role');

-- ==============================================================================
-- 11. 確保 Realtime 廣播正常運作
-- ==============================================================================
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.debate_rooms;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.debate_messages;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;
