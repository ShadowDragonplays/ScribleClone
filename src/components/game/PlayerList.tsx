import type { Player } from "@/hooks/useRoom";
import { Crown, Pencil, Check, X, Gavel } from "lucide-react";

interface Props {
  players: Player[];
  drawerClientId: string | null;
  hostClientId: string;
  correctGuessers: string[];
  myClientId: string;
  canKick?: boolean;
  onKick?: (clientId: string) => void;
  // votekick
  kickVotes?: Record<string, string[]>;
  onVoteKick?: (clientId: string) => void;
}

export function PlayerList({
  players,
  drawerClientId,
  hostClientId,
  correctGuessers,
  myClientId,
  canKick,
  onKick,
  kickVotes,
  onVoteKick,
}: Props) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const eligibleVoters = players.length - 1; // everyone except the target
  return (
    <div className="bg-card chunky overflow-hidden">
      <div className="px-3 py-2 border-b-2 border-border bg-accent font-display font-semibold">
        Players ({players.length})
      </div>
      <ul className="divide-y-2 divide-border">
        {sorted.map((p, i) => {
          const isDrawer = p.client_id === drawerClientId;
          const isHost = p.client_id === hostClientId;
          const guessed = correctGuessers.includes(p.client_id);
          const me = p.client_id === myClientId;
          const showKick = canKick && !isHost && !me;
          const votes = kickVotes?.[p.client_id] ?? [];
          const myVote = votes.includes(myClientId);
          const threshold = Math.max(1, Math.floor(eligibleVoters / 2) + 1);
          const canVote = !!onVoteKick && !isHost && !me;
          return (
            <li key={p.id} className={`flex items-center gap-2 px-3 py-2 ${isDrawer ? "bg-secondary" : ""}`}>
              <span className="w-5 text-xs font-display text-muted-foreground">#{i + 1}</span>
              <span className="w-3 h-3 rounded-full ink-border" style={{ background: p.color }} />
              <span className="font-medium truncate flex-1">
                {p.name}{me && <span className="text-muted-foreground"> (you)</span>}
              </span>
              {isHost && <Crown size={14} className="text-primary" />}
              {isDrawer && <Pencil size={14} className="text-foreground" />}
              {guessed && <Check size={14} className="text-success" />}
              <span className="font-display font-semibold tabular-nums">{p.score}</span>
              {canVote && (
                <button
                  onClick={() => onVoteKick?.(p.client_id)}
                  title={myVote ? `Vote cast (${votes.length}/${threshold})` : `Vote kick (${votes.length}/${threshold})`}
                  className={`w-5 h-5 rounded-sm flex items-center justify-center press ${
                    myVote
                      ? "bg-fun-pink text-white"
                      : "bg-fun-pink/10 hover:bg-fun-pink hover:text-white text-fun-pink"
                  }`}
                  aria-label={`Vote kick ${p.name}`}
                >
                  <Gavel size={11} />
                </button>
              )}
              {showKick && (
                <button
                  onClick={() => onKick?.(p.client_id)}
                  title="Kick player (host)"
                  className="w-5 h-5 rounded-sm bg-destructive/10 hover:bg-destructive hover:text-destructive-foreground text-destructive flex items-center justify-center press"
                  aria-label={`Kick ${p.name}`}
                >
                  <X size={12} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
