
CREATE TABLE public.game_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid,
  room_code text NOT NULL,
  total_rounds integer NOT NULL DEFAULT 0,
  winner_name text,
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  finished_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX game_history_finished_at_idx ON public.game_history (finished_at DESC);
CREATE INDEX game_history_room_code_idx ON public.game_history (room_code, finished_at DESC);

GRANT SELECT, INSERT ON public.game_history TO anon, authenticated;
GRANT ALL ON public.game_history TO service_role;

ALTER TABLE public.game_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "game_history anon read" ON public.game_history
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "game_history anon insert" ON public.game_history
  FOR INSERT TO anon, authenticated WITH CHECK (true);
