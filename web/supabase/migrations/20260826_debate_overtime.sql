-- ==============================================================================
-- 數學無法黨 (MUP) - 辯論加時機制遷移腳本 (Idempotent)
-- ==============================================================================

ALTER TABLE public.debate_rooms
  ADD COLUMN IF NOT EXISTS pro_overtime_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS con_overtime_used integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'debate_rooms_pro_overtime_used_nonneg'
      AND conrelid = 'public.debate_rooms'::regclass
  ) THEN
    ALTER TABLE public.debate_rooms
      ADD CONSTRAINT debate_rooms_pro_overtime_used_nonneg CHECK (pro_overtime_used >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'debate_rooms_con_overtime_used_nonneg'
      AND conrelid = 'public.debate_rooms'::regclass
  ) THEN
    ALTER TABLE public.debate_rooms
      ADD CONSTRAINT debate_rooms_con_overtime_used_nonneg CHECK (con_overtime_used >= 0);
  END IF;
END $$;
