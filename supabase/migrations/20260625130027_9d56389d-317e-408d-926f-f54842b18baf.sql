
DROP POLICY IF EXISTS "rooms anon create" ON public.rooms;
DROP POLICY IF EXISTS "players anon join" ON public.players;
-- messages anon insert kept (has length + kind constraint)
