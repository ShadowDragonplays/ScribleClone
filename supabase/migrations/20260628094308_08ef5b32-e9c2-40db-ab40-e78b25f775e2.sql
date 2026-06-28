
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS custom_words jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS kick_votes jsonb NOT NULL DEFAULT '{}'::jsonb;
