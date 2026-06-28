
-- Skribbl clone schema. Anonymous play: identity is a client-generated UUID stored in localStorage.
-- MVP uses permissive anon policies; the app validates membership in code.

CREATE TABLE public.rooms (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  host_client_id TEXT NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'lobby', -- lobby | choosing | drawing | round_end | game_over
  settings JSONB NOT NULL DEFAULT '{"maxPlayers":8,"rounds":3,"drawTime":80,"wordCount":3}'::jsonb,
  current_round INT NOT NULL DEFAULT 0,
  drawer_order JSONB NOT NULL DEFAULT '[]'::jsonb, -- array of client_ids for current round
  current_drawer_client_id TEXT,
  current_word TEXT,
  word_options JSONB,
  round_started_at TIMESTAMPTZ,
  round_ends_at TIMESTAMPTZ,
  correct_guessers JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX rooms_code_idx ON public.rooms(code);
CREATE INDEX rooms_public_idx ON public.rooms(is_public, status);

CREATE TABLE public.players (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#fbbf24',
  score INT NOT NULL DEFAULT 0,
  is_host BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(room_id, client_id)
);

CREATE INDEX players_room_idx ON public.players(room_id);

CREATE TABLE public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  player_client_id TEXT,
  player_name TEXT,
  player_color TEXT,
  text TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'chat', -- chat | guess | correct | system | close
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX messages_room_idx ON public.messages(room_id, created_at);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO anon, authenticated;
GRANT ALL ON public.rooms, public.players, public.messages TO service_role;

-- RLS (permissive for MVP anonymous play; the app enforces membership)
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rooms anon all" ON public.rooms FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "players anon all" ON public.players FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "messages anon all" ON public.messages FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.players;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- updated_at trigger for rooms
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER rooms_touch_updated_at BEFORE UPDATE ON public.rooms
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
