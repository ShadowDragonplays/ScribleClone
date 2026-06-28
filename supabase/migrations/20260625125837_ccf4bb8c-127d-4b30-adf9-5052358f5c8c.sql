
-- 1. room_secrets: server-only host token + secret word state
CREATE TABLE public.room_secrets (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  host_token uuid NOT NULL DEFAULT gen_random_uuid(),
  current_word text,
  word_options jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.room_secrets TO service_role;
ALTER TABLE public.room_secrets ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated policies = no access via Data API.

-- Backfill secrets row for any existing rooms
INSERT INTO public.room_secrets (room_id, current_word, word_options)
SELECT id, current_word, word_options FROM public.rooms
ON CONFLICT (room_id) DO NOTHING;

-- 2. Drop secret columns from publicly-readable rooms
ALTER TABLE public.rooms DROP COLUMN IF EXISTS current_word;
ALTER TABLE public.rooms DROP COLUMN IF EXISTS word_options;

-- 3. Replace permissive policies on rooms
DROP POLICY IF EXISTS "rooms anon all" ON public.rooms;
CREATE POLICY "rooms public read" ON public.rooms
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "rooms anon create" ON public.rooms
  FOR INSERT TO anon, authenticated WITH CHECK (true);
-- No anon UPDATE/DELETE; only service_role (server functions) can mutate.

-- 4. Tighten players
DROP POLICY IF EXISTS "players anon all" ON public.players;
CREATE POLICY "players public read" ON public.players
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "players anon join" ON public.players
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(name) BETWEEN 1 AND 24);
-- No anon UPDATE/DELETE — scores are server-only.

ALTER TABLE public.players
  ADD CONSTRAINT players_name_length CHECK (char_length(name) BETWEEN 1 AND 24);

-- 5. Tighten messages + length cap
DROP POLICY IF EXISTS "messages anon all" ON public.messages;
CREATE POLICY "messages public read" ON public.messages
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "messages anon insert" ON public.messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(text) BETWEEN 1 AND 500 AND kind = 'chat');
-- No UPDATE/DELETE for anon. System / correct / close messages are inserted server-side.

ALTER TABLE public.messages
  ADD CONSTRAINT messages_text_length CHECK (char_length(text) BETWEEN 1 AND 500);

-- 6. Lock down game_history (read-only for anon)
DROP POLICY IF EXISTS "game_history anon insert" ON public.game_history;
DROP POLICY IF EXISTS "game_history anon read" ON public.game_history;
CREATE POLICY "game_history public read" ON public.game_history
  FOR SELECT TO anon, authenticated USING (true);
-- Only service_role can insert.

-- 7. updated_at trigger for room_secrets
CREATE TRIGGER touch_room_secrets_updated_at
  BEFORE UPDATE ON public.room_secrets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
