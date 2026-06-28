import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Trophy, Clock, ArrowLeft, Loader2 } from "lucide-react";

export const Route = createFileRoute("/history")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Skribl — recent games & top players" },
      { name: "description", content: "Browse recent finished games and the top players across rooms." },
    ],
  }),
  component: HistoryPage,
});

interface ResultEntry {
  client_id: string;
  name: string;
  color: string;
  score: number;
}

interface GameRow {
  id: string;
  room_code: string;
  total_rounds: number;
  winner_name: string | null;
  results: ResultEntry[];
  finished_at: string;
}

function HistoryPage() {
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("game_history")
        .select("*")
        .order("finished_at", { ascending: false })
        .limit(100);
      setGames(
        (data ?? []).map((g) => ({
          ...g,
          results: (g.results ?? []) as unknown as ResultEntry[],
        })) as GameRow[]
      );
    })();
  }, []);

  const filtered = (games ?? []).filter((g) =>
    filter ? g.room_code.toUpperCase().includes(filter.toUpperCase()) : true
  );

  // Aggregate top players across all games (by name)
  const topPlayers = aggregateTop(games ?? []);

  return (
    <main className="min-h-screen px-4 py-8 max-w-5xl mx-auto">
      <header className="flex items-center gap-3 mb-6">
        <Link to="/" className="p-2 bg-card chunky-sm press" aria-label="Home">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-display text-4xl">
          <span className="text-primary">Hall</span> <span className="text-fun-pink">of fame</span>
        </h1>
      </header>

      {games === null ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin" />
        </div>
      ) : (
        <div className="grid md:grid-cols-[1fr_280px] gap-6">
          {/* Recent games */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-2xl flex items-center gap-2">
                <Clock size={20} /> Recent games
              </h2>
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by code"
                className="px-3 py-1.5 bg-white ink-border rounded-md text-sm font-display uppercase tracking-widest w-32"
                maxLength={8}
              />
            </div>
            {filtered.length === 0 ? (
              <div className="bg-card chunky p-8 text-center text-muted-foreground">
                No finished games yet. Play a round to fill this up!
              </div>
            ) : (
              <ul className="space-y-3">
                {filtered.map((g) => (
                  <GameCard key={g.id} game={g} />
                ))}
              </ul>
            )}
          </section>

          {/* Top players */}
          <aside>
            <h2 className="font-display text-2xl mb-3 flex items-center gap-2">
              <Trophy size={20} className="text-primary" /> Top players
            </h2>
            {topPlayers.length === 0 ? (
              <div className="bg-card chunky p-4 text-sm text-muted-foreground">
                No stats yet.
              </div>
            ) : (
              <ol className="bg-card chunky divide-y-2 divide-border">
                {topPlayers.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-2 px-3 py-2">
                    <span className="w-5 font-display text-xs text-muted-foreground">
                      #{i + 1}
                    </span>
                    <span
                      className="w-3 h-3 rounded-full ink-border"
                      style={{ background: p.color }}
                    />
                    <span className="flex-1 truncate font-medium">{p.name}</span>
                    <span className="font-display tabular-nums">{p.totalScore}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="text-xs text-muted-foreground mt-2 px-1">
              Aggregated across the last {games.length} games.
            </p>
          </aside>
        </div>
      )}
    </main>
  );
}

function GameCard({ game }: { game: GameRow }) {
  const [open, setOpen] = useState(false);
  const top = game.results.slice(0, 3);
  return (
    <li className="bg-card chunky overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left press"
      >
        <Trophy size={18} className="text-primary shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-display text-lg truncate">
            {game.winner_name ?? "Nobody"} wins
          </div>
          <div className="text-xs text-muted-foreground">
            Room <span className="font-display tracking-widest">{game.room_code}</span> · {game.total_rounds} rounds · {timeAgo(game.finished_at)}
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2">
          {top.map((p) => (
            <span
              key={p.client_id}
              className="px-2 py-0.5 ink-border rounded-full text-xs font-medium bg-white"
              style={{ borderColor: p.color }}
            >
              {p.name} · {p.score}
            </span>
          ))}
        </div>
      </button>
      {open && (
        <ul className="border-t-2 border-border divide-y-2 divide-border bg-background/50">
          {game.results.map((p, i) => (
            <li key={p.client_id} className="flex items-center gap-2 px-4 py-2">
              <span className="w-5 text-xs font-display text-muted-foreground">#{i + 1}</span>
              <span
                className="w-3 h-3 rounded-full ink-border"
                style={{ background: p.color }}
              />
              <span className="flex-1 truncate">{p.name}</span>
              <span className="font-display tabular-nums">{p.score}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function aggregateTop(games: GameRow[]) {
  const map = new Map<string, { name: string; color: string; totalScore: number; games: number; wins: number }>();
  for (const g of games) {
    for (const p of g.results) {
      const key = p.name.toLowerCase();
      const entry = map.get(key) ?? { name: p.name, color: p.color, totalScore: 0, games: 0, wins: 0 };
      entry.totalScore += p.score;
      entry.games += 1;
      if (g.winner_name && g.winner_name.toLowerCase() === key) entry.wins += 1;
      map.set(key, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.totalScore - a.totalScore).slice(0, 10);
}

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
