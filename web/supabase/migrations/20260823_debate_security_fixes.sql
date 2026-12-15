-- ==============================================================================
-- 數學無法黨 (MUP) - 辯論系統安全性與原子性修復遷移腳本 (Idempotent)
-- ==============================================================================

-- ==============================================================================
-- 1. Issue #1: 觀眾投票紀錄表 (public.debate_spectator_votes) 與唯讀 RLS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.debate_spectator_votes (
  room_id uuid NOT NULL REFERENCES public.debate_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  stance text NOT NULL CHECK (stance IN ('pro', 'con')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

ALTER TABLE IF EXISTS public.debate_spectator_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "debate_spectator_votes_select_policy" ON public.debate_spectator_votes;
CREATE POLICY "debate_spectator_votes_select_policy" ON public.debate_spectator_votes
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

-- ==============================================================================
-- 2. Issue #3: 收緊 public.debate_rooms INSERT RLS，防止偽造狀態/勝者/他人房間
--    (相容建立正方或反方等待中房間)
-- ==============================================================================
DROP POLICY IF EXISTS "debate_rooms_insert_policy" ON public.debate_rooms;
CREATE POLICY "debate_rooms_insert_policy" ON public.debate_rooms
  FOR INSERT
  WITH CHECK (
    (select auth.role()) = 'service_role'
    OR (
      (
        ((select auth.uid())::text = pro_user_id::text AND con_user_id IS NULL)
        OR ((select auth.uid())::text = con_user_id::text AND pro_user_id IS NULL)
      )
      AND status = 'waiting'
      AND phase = 'opening'
      AND winner IS NULL
      AND current_turn IS NULL
    )
  );

-- ==============================================================================
-- 3. Issue #4: 收緊 public.async_debate_posts INSERT RLS 與完整性觸發器
-- ==============================================================================
DROP POLICY IF EXISTS "async_debate_posts_insert_policy" ON public.async_debate_posts;
CREATE POLICY "async_debate_posts_insert_policy" ON public.async_debate_posts
  FOR INSERT
  WITH CHECK (
    (select auth.role()) = 'service_role'
    OR (
      (select auth.uid())::text = user_id::text
      AND COALESCE(array_length(liked_by_users, 1), 0) = 0
      AND stance IN ('pro', 'con')
    )
  );

CREATE OR REPLACE FUNCTION public.enforce_async_debate_post_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_parent_article_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.articles a
    WHERE a.id = NEW.article_id
      AND COALESCE(a.disabled, false) = false
  ) THEN
    RAISE EXCEPTION 'Target article does not exist or is disabled'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.parent_post_id IS NOT NULL THEN
    SELECT p.article_id
    INTO v_parent_article_id
    FROM public.async_debate_posts p
    WHERE p.id = NEW.parent_post_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Parent post does not exist'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF v_parent_article_id IS DISTINCT FROM NEW.article_id THEN
      RAISE EXCEPTION 'Parent post belongs to a different article'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  NEW.liked_by_users := '{}'::text[];
  NEW.created_at := now();
  NEW.updated_at := now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_async_debate_post_integrity ON public.async_debate_posts;
CREATE TRIGGER trg_enforce_async_debate_post_integrity
  BEFORE INSERT ON public.async_debate_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_async_debate_post_integrity();

-- ==============================================================================
-- 4. Issue #6: matchmaking_queue 等待中單一使用者部分唯一索引
-- ==============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_matchmaking_queue_waiting_user
  ON public.matchmaking_queue (user_id)
  WHERE status = 'waiting';

-- ==============================================================================
-- 5. Issue #11: 修正 debate_judgments 讀取權限並加入 supabase_realtime 廣播
-- ==============================================================================
DROP POLICY IF EXISTS "debate_judgments_select_policy" ON public.debate_judgments;
CREATE POLICY "debate_judgments_select_policy" ON public.debate_judgments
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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'debate_judgments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.debate_judgments;
  END IF;
END $$;

-- ==============================================================================
-- 6. Shared RPC 1: 原子性觀眾投票 public.cast_spectator_vote
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.cast_spectator_vote(
  p_room_id uuid,
  p_user_id uuid,
  p_stance text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room RECORD;
  v_pro_votes integer;
  v_con_votes integer;
BEGIN
  IF p_room_id IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('error', '無效的參數');
  END IF;

  IF p_stance IS NULL OR p_stance NOT IN ('pro', 'con') THEN
    RETURN jsonb_build_object('error', '無效的立場');
  END IF;

  SELECT visibility, status, pro_user_id, con_user_id
  INTO v_room
  FROM public.debate_rooms
  WHERE id = p_room_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', '找不到該房間');
  END IF;

  IF v_room.visibility IS DISTINCT FROM 'public' THEN
    RETURN jsonb_build_object('error', '私人房間不開放觀眾投票');
  END IF;

  IF v_room.status IS NULL OR v_room.status NOT IN ('active', 'completed', 'judging', 'judged') THEN
    RETURN jsonb_build_object('error', '目前房間狀態不允許投票');
  END IF;

  IF (v_room.pro_user_id IS NOT NULL AND v_room.pro_user_id::text = p_user_id::text)
     OR (v_room.con_user_id IS NOT NULL AND v_room.con_user_id::text = p_user_id::text) THEN
    RETURN jsonb_build_object('error', '參賽者不能參與觀眾投票');
  END IF;

  INSERT INTO public.debate_spectator_votes (room_id, user_id, stance)
  VALUES (p_room_id, p_user_id, p_stance)
  ON CONFLICT (room_id, user_id) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', '您已經投過票了');
  END IF;

  INSERT INTO public.debate_judgments (
    room_id,
    spectator_pro_votes,
    spectator_con_votes,
    spectator_winner
  )
  VALUES (
    p_room_id,
    CASE WHEN p_stance = 'pro' THEN 1 ELSE 0 END,
    CASE WHEN p_stance = 'con' THEN 1 ELSE 0 END,
    p_stance
  )
  ON CONFLICT (room_id) DO UPDATE
  SET
    spectator_pro_votes = COALESCE(public.debate_judgments.spectator_pro_votes, 0)
      + CASE WHEN p_stance = 'pro' THEN 1 ELSE 0 END,
    spectator_con_votes = COALESCE(public.debate_judgments.spectator_con_votes, 0)
      + CASE WHEN p_stance = 'con' THEN 1 ELSE 0 END,
    spectator_winner = CASE
      WHEN (COALESCE(public.debate_judgments.spectator_pro_votes, 0) + CASE WHEN p_stance = 'pro' THEN 1 ELSE 0 END)
         > (COALESCE(public.debate_judgments.spectator_con_votes, 0) + CASE WHEN p_stance = 'con' THEN 1 ELSE 0 END)
        THEN 'pro'
      WHEN (COALESCE(public.debate_judgments.spectator_con_votes, 0) + CASE WHEN p_stance = 'con' THEN 1 ELSE 0 END)
         > (COALESCE(public.debate_judgments.spectator_pro_votes, 0) + CASE WHEN p_stance = 'pro' THEN 1 ELSE 0 END)
        THEN 'con'
      ELSE 'tie'
    END
  RETURNING spectator_pro_votes, spectator_con_votes
  INTO v_pro_votes, v_con_votes;

  RETURN jsonb_build_object(
    'pro_votes', v_pro_votes,
    'con_votes', v_con_votes
  );
END;
$$;

-- ==============================================================================
-- 7. Shared RPC 2: 原子性切換非同步辯論按讚 public.toggle_async_debate_like
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.toggle_async_debate_like(
  p_post_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_likes text[];
  v_new_likes text[];
  v_user_text text;
  v_liked boolean;
BEGIN
  IF p_post_id IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('error', '無效的參數');
  END IF;

  SELECT COALESCE(liked_by_users, '{}'::text[])
  INTO v_likes
  FROM public.async_debate_posts
  WHERE id = p_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Post not found');
  END IF;

  v_user_text := p_user_id::text;

  IF v_user_text = ANY(v_likes) THEN
    v_new_likes := array_remove(v_likes, v_user_text);
    v_liked := false;
  ELSE
    v_new_likes := array_append(v_likes, v_user_text);
    v_liked := true;
  END IF;

  v_new_likes := COALESCE(v_new_likes, '{}'::text[]);

  UPDATE public.async_debate_posts
  SET liked_by_users = v_new_likes
  WHERE id = p_post_id;

  RETURN jsonb_build_object(
    'liked', v_liked,
    'liked_by_users', to_jsonb(v_new_likes)
  );
END;
$$;

-- ==============================================================================
-- 8. Shared RPC 3: 原子性結算房間與 Elo 計分 public.apply_debate_elo
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.apply_debate_elo(
  p_room_id uuid,
  p_winner text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pro_id uuid;
  v_con_id uuid;
  v_pro_elo integer;
  v_con_elo integer;
  v_expected_pro double precision;
  v_expected_con double precision;
  v_actual_pro double precision;
  v_actual_con double precision;
  v_new_pro_elo integer;
  v_new_con_elo integer;
BEGIN
  IF p_room_id IS NULL OR p_winner IS NULL OR p_winner NOT IN ('pro', 'con', 'tie', 'draw') THEN
    RETURN jsonb_build_object('applied', false, 'error', 'Invalid winner');
  END IF;

  UPDATE public.debate_rooms
  SET status = 'judged',
      winner = p_winner
  WHERE id = p_room_id
    AND status <> 'judged'
  RETURNING pro_user_id, con_user_id
  INTO v_pro_id, v_con_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('applied', false);
  END IF;

  IF v_pro_id IS NULL OR v_con_id IS NULL OR v_pro_id = v_con_id THEN
    RETURN jsonb_build_object('applied', true);
  END IF;

  PERFORM 1
  FROM public.users
  WHERE user_id IN (v_pro_id, v_con_id)
  ORDER BY user_id ASC
  FOR UPDATE;

  SELECT elo_rating INTO v_pro_elo FROM public.users WHERE user_id = v_pro_id;
  SELECT elo_rating INTO v_con_elo FROM public.users WHERE user_id = v_con_id;

  IF v_pro_elo IS NULL OR v_con_elo IS NULL THEN
    RETURN jsonb_build_object('applied', true);
  END IF;

  v_expected_pro := 1.0 / (1.0 + power(10.0::double precision, (v_con_elo - v_pro_elo)::double precision / 400.0));
  v_expected_con := 1.0 / (1.0 + power(10.0::double precision, (v_pro_elo - v_con_elo)::double precision / 400.0));

  IF p_winner = 'pro' THEN
    v_actual_pro := 1.0;
    v_actual_con := 0.0;
  ELSIF p_winner = 'con' THEN
    v_actual_pro := 0.0;
    v_actual_con := 1.0;
  ELSE
    v_actual_pro := 0.5;
    v_actual_con := 0.5;
  END IF;

  v_new_pro_elo := GREATEST(0, ROUND(v_pro_elo + 32.0 * (v_actual_pro - v_expected_pro))::integer);
  v_new_con_elo := GREATEST(0, ROUND(v_con_elo + 32.0 * (v_actual_con - v_expected_con))::integer);

  UPDATE public.users
  SET
    elo_rating = v_new_pro_elo,
    debate_wins = COALESCE(debate_wins, 0) + CASE WHEN p_winner = 'pro' THEN 1 ELSE 0 END,
    debate_losses = COALESCE(debate_losses, 0) + CASE WHEN p_winner = 'con' THEN 1 ELSE 0 END,
    debate_draws = COALESCE(debate_draws, 0) + CASE WHEN p_winner IN ('tie', 'draw') THEN 1 ELSE 0 END
  WHERE user_id = v_pro_id;

  UPDATE public.users
  SET
    elo_rating = v_new_con_elo,
    debate_wins = COALESCE(debate_wins, 0) + CASE WHEN p_winner = 'con' THEN 1 ELSE 0 END,
    debate_losses = COALESCE(debate_losses, 0) + CASE WHEN p_winner = 'pro' THEN 1 ELSE 0 END,
    debate_draws = COALESCE(debate_draws, 0) + CASE WHEN p_winner IN ('tie', 'draw') THEN 1 ELSE 0 END
  WHERE user_id = v_con_id;

  RETURN jsonb_build_object(
    'applied', true,
    'pro_elo', v_new_pro_elo,
    'con_elo', v_new_con_elo
  );
END;
$$;

-- ==============================================================================
-- 9. 限制 RPC 僅限 service_role 呼叫
-- ==============================================================================
REVOKE ALL ON FUNCTION public.cast_spectator_vote(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_spectator_vote(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.toggle_async_debate_like(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_async_debate_like(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.apply_debate_elo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_debate_elo(uuid, text) TO service_role;
