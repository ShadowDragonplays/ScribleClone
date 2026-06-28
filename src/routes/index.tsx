import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getClientId,
  getStoredName,
  setStoredName,
  getStoredColor,
  setStoredColor,
  setHostToken,
  COLOR_PALETTE,
} from "@/lib/identity";
import { createRoomFn, joinRoomFn, quickJoinFn, listPublicRoomsFn } from "@/lib/game.functions";
import { Pencil, Palette, Users, Sparkles, Trophy } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Skribl — multiplayer drawing & guessing" },
      { name: "description", content: "Draw, guess, and laugh. Create a private room or join your friends." },
      { property: "og:title", content: "Skribl — multiplayer drawing & guessing" },
      { property: "og:description", content: "Draw, guess, and laugh. Create a private room or join your friends." },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const createRoomCall = useServerFn(createRoomFn);
  const joinRoomCall = useServerFn(joinRoomFn);
  const quickJoinCall = useServerFn(quickJoinFn);
  const listPublicCall = useServerFn(listPublicRoomsFn);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<Awaited<ReturnType<typeof listPublicRoomsFn>> | null>(null);
  const [showBrowser, setShowBrowser] = useState(false);

  useEffect(() => {
    setName(getStoredName());
    setColor(getStoredColor());
  }, []);

  async function refreshPublicRooms() {
    try {
      const rows = await listPublicCall({});
      setPublicRooms(rows);
    } catch {
      setPublicRooms([]);
    }
  }

  useEffect(() => {
    if (!showBrowser) return;
    refreshPublicRooms();
    const id = setInterval(refreshPublicRooms, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showBrowser]);

  function persistIdentity() {
    const n = name.trim().slice(0, 18) || `Player${Math.floor(Math.random() * 1000)}`;
    setStoredName(n);
    setStoredColor(color);
    return n;
  }

  async function createRoom() {
    setErr(null);
    setBusy(true);
    try {
      const displayName = persistIdentity();
      const clientId = getClientId();
      const result = await createRoomCall({ data: { clientId, name: displayName, color } });
      setHostToken(result.roomId, result.hostToken);
      navigate({ to: "/r/$code", params: { code: result.code } });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) return setErr("Enter a valid room code");
    setBusy(true);
    try {
      const displayName = persistIdentity();
      const clientId = getClientId();
      const result = await joinRoomCall({ data: { code, clientId, name: displayName, color } });
      navigate({ to: "/r/$code", params: { code: result.code } });
    } catch (e) {
      setErr((e as Error).message || "Could not join");
    } finally {
      setBusy(false);
    }
  }

  async function quickJoin() {
    setErr(null);
    setBusy(true);
    try {
      const displayName = persistIdentity();
      const clientId = getClientId();
      const result = await quickJoinCall({ data: { clientId, name: displayName, color } });
      navigate({ to: "/r/$code", params: { code: result.code } });
    } catch (e) {
      setErr((e as Error).message || "No public rooms available");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-10 flex items-center justify-center bg-background">
      <div className="w-full max-w-5xl grid md:grid-cols-[1.1fr_1fr] gap-8 items-center">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-secondary chunky-sm">
            <Sparkles size={14} /> <span className="text-sm font-medium">Free · No login</span>
          </div>
          <h1 className="font-display text-6xl md:text-7xl leading-none">
            <span className="text-primary">Skri</span>
            <span className="text-fun-pink">bl</span>
            <span className="text-fun-blue">.</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-md">
            Doodle a word, watch your friends spiral while they guess. Real-time multiplayer drawing in your browser.
          </p>
          <div className="flex flex-wrap gap-2 text-sm">
            <Feature icon={<Pencil size={14} />} label="Live drawing" />
            <Feature icon={<Users size={14} />} label="Up to 20 players" />
            <Feature icon={<Palette size={14} />} label="Brush, colors, undo" />
          </div>
          <Link
            to="/history"
            className="inline-flex items-center gap-2 mt-2 px-4 py-2 bg-card chunky-sm press text-sm font-display"
          >
            <Trophy size={14} className="text-primary" /> Recent games & top players
          </Link>
        </div>

        <div className="bg-card chunky-lg p-6 chunky space-y-5">
          <div>
            <label className="font-display text-sm">Your name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={18}
              placeholder="Sketchmaster"
              className="mt-1 w-full px-3 py-2 bg-white ink-border rounded-md font-medium"
            />
          </div>
          <div>
            <label className="font-display text-sm">Pick a color</label>
            <div className="mt-1 flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-8 h-8 rounded-full ink-border press ${color === c ? "ring-4 ring-primary" : ""}`}
                  style={{ background: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>

          <button
            onClick={createRoom}
            disabled={busy}
            className="w-full h-12 bg-primary text-primary-foreground font-display text-lg chunky press disabled:opacity-50"
          >
            Create a room
          </button>

          <div className="relative text-center text-sm text-muted-foreground">
            <span className="px-2 bg-card relative z-10">or join with code</span>
            <span className="absolute left-0 right-0 top-1/2 border-t-2 border-border -z-0" />
          </div>

          <form onSubmit={joinRoom} className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              className="flex-1 px-3 py-2 bg-white ink-border rounded-md font-display text-lg tracking-widest uppercase"
              maxLength={8}
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 bg-accent text-accent-foreground font-display chunky press disabled:opacity-50"
            >
              Join
            </button>
          </form>

          <button
            type="button"
            onClick={quickJoin}
            disabled={busy}
            className="w-full h-10 bg-fun-blue text-white font-display chunky-sm press disabled:opacity-50"
          >
            🌍 Quick-join a public room
          </button>

          <button
            type="button"
            onClick={() => setShowBrowser((s) => !s)}
            className="w-full text-sm font-display underline underline-offset-4 text-muted-foreground hover:text-foreground press"
          >
            {showBrowser ? "Hide public rooms" : "Browse public rooms"}
          </button>

          {showBrowser && (
            <div className="bg-background ink-border rounded-md p-2 max-h-60 overflow-y-auto space-y-1">
              {publicRooms === null && (
                <p className="text-xs text-muted-foreground py-2 text-center">Loading…</p>
              )}
              {publicRooms?.length === 0 && (
                <p className="text-xs text-muted-foreground py-2 text-center">
                  No public rooms — create one and toggle it Public!
                </p>
              )}
              {publicRooms?.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={async () => {
                    setJoinCode(r.code);
                    const displayName = persistIdentity();
                    const clientId = getClientId();
                    setBusy(true);
                    try {
                      const result = await joinRoomCall({ data: { code: r.code, clientId, name: displayName, color } });
                      navigate({ to: "/r/$code", params: { code: result.code } });
                    } catch (e) {
                      setErr((e as Error).message || "Could not join");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full text-left flex items-center justify-between px-2 py-1.5 bg-card ink-border rounded press text-sm"
                >
                  <span className="font-display tracking-widest">{r.code}</span>
                  <span className="text-xs text-muted-foreground capitalize">
                    {r.category} · R{r.currentRound}/{r.rounds}
                  </span>
                  <span className="text-xs font-display">
                    {r.playerCount}/{r.maxPlayers}
                  </span>
                </button>
              ))}
            </div>
          )}

          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
      </div>

      <Link to="/" className="sr-only">Home</Link>
    </main>
  );
}

function Feature({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 bg-card chunky-sm">
      {icon} {label}
    </span>
  );
}
