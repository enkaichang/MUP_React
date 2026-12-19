-- ==============================================================================
-- 數學無法黨 (MUP) - 修復 public.apply_debate_elo 中 users.user_id 型別不符 (text = uuid)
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
  v_pro_text text;
  v_con_text text;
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
      winner = p_winner,
      judging_started_at = NULL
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

  v_pro_text := v_pro_id::text;
  v_con_text := v_con_id::text;

  PERFORM 1
  FROM public.users
  WHERE user_id::text IN (v_pro_text, v_con_text)
  ORDER BY user_id::text ASC
  FOR UPDATE;

  SELECT elo_rating INTO v_pro_elo FROM public.users WHERE user_id::text = v_pro_text;
  SELECT elo_rating INTO v_con_elo FROM public.users WHERE user_id::text = v_con_text;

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
  WHERE user_id::text = v_pro_text;

  UPDATE public.users
  SET
    elo_rating = v_new_con_elo,
    debate_wins = COALESCE(debate_wins, 0) + CASE WHEN p_winner = 'con' THEN 1 ELSE 0 END,
    debate_losses = COALESCE(debate_losses, 0) + CASE WHEN p_winner = 'pro' THEN 1 ELSE 0 END,
    debate_draws = COALESCE(debate_draws, 0) + CASE WHEN p_winner IN ('tie', 'draw') THEN 1 ELSE 0 END
  WHERE user_id::text = v_con_text;

  RETURN jsonb_build_object(
    'applied', true,
    'pro_elo', v_new_pro_elo,
    'con_elo', v_new_con_elo
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_debate_elo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_debate_elo(uuid, text) TO service_role;
