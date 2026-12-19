-- ==============================================================================
-- 數學無法黨 (MUP) - 辯論系統強化遷移腳本 (Idempotent)
-- ==============================================================================

-- ==============================================================================
-- 1. debate_rooms 新增邀請碼索引欄位、質詢者狀態欄位與評分鎖定時間戳記
-- ==============================================================================
ALTER TABLE public.debate_rooms
  ADD COLUMN IF NOT EXISTS invite_code text;

CREATE INDEX IF NOT EXISTS idx_debate_rooms_invite_code
  ON public.debate_rooms (invite_code)
  WHERE invite_code IS NOT NULL;

ALTER TABLE public.debate_rooms
  ADD COLUMN IF NOT EXISTS questioner text;

ALTER TABLE public.debate_rooms
  ADD COLUMN IF NOT EXISTS judging_started_at timestamptz;

-- ==============================================================================
-- 2. 更新原子性觀眾投票 RPC：允許 'finished' 狀態參與投票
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

  IF v_room.status IS NULL OR v_room.status NOT IN ('active', 'completed', 'judging', 'judged', 'finished') THEN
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
-- 3. 維持 RPC 僅限 service_role 呼叫
-- ==============================================================================
REVOKE ALL ON FUNCTION public.cast_spectator_vote(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_spectator_vote(uuid, uuid, text) TO service_role;
