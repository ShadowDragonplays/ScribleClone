import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRoom, type RoomSettings } from "@/hooks/useRoom";
import { useDrawing } from "@/hooks/useDrawing";
import {
  getClientId,
  getStoredName,
  getStoredColor,
  getHostToken,
} from "@/lib/identity";
import {
  joinRoomFn,
  startGameFn,
  pickWordFn,
  submitGuessFn,
  tickRoundFn,
  advanceRoundFn,
  playAgainFn,
  updateSettingsFn,
  leaveRoomFn,
  getDrawerStateFn,
  kickPlayerFn,
  voteKickFn,
  setCustomWordsFn,
} from "@/lib/game.functions";
import { ALL_CATEGORIES, type WordCategory } from "@/lib/words";
import { DrawingCanvas } from "@/components/game/DrawingCanvas";
import { DrawingToolbar } from "@/components/game/DrawingToolbar";
import { ChatPanel } from "@/components/game/ChatPanel";
import { PlayerList } from "@/components/game/PlayerList";
import { Crown, Copy, Check, Clock, Trophy, Loader2, Globe, Lock, Lightbulb } from "lucide-react";

export const Route = createFileRoute("/r/$code")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Skribl room" },
      { name: "description", content: "Join the drawing room and start guessing!" },
    ],
  }),
  component: RoomPage,
});

function RoomPage() {
  const { code } = Route.useParams();
  const navigate = useNavigate();
  const [clientId] = useState(getClientId);
  const { room, players, messages, loading, error } = useRoom(code);
  const joinCall = useServerFn(joinRoomFn);

  // join via server function if we aren't already in the players list
  useEffect(() => {
    if (!room || !clientId) return;
    if (players.some((p) => p.client_id === clientId)) return;
    const name = getStoredName() || `Player${Math.floor(Math.random() * 1000)}`;
    const color = getStoredColor();
    joinCall({ data: { code: room.code, clientId, name, color } }).catch((e) =>
      console.error(e)
    );
  }, [room, players, clientId, joinCall]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }
  if (error || !room) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <h1 className="font-display text-3xl">Room not found</h1>
        <Link to="/" className="px-4 py-2 bg-primary text-primary-foreground chunky press">
          Go home
        </Link>
      </div>
    );
  }

  const isHost = room.host_client_id === clientId;
  const settings = (room.settings ?? {}) as unknown as RoomSettings;

  return (
    <RoomInner
      room={room}
      players={players}
      messages={messages}
      clientId={clientId}
      isHost={isHost}
      settings={settings}
      onLeave={() => navigate({ to: "/" })}
    />
  );
}

interface InnerProps {
  room: NonNullable<ReturnType<typeof useRoom>["room"]>;
  players: ReturnType<typeof useRoom>["players"];
  messages: ReturnType<typeof useRoom>["messages"];
  clientId: string;
  isHost: boolean;
  settings: RoomSettings;
  onLeave: () => void;
}

function RoomInner({ room, players, messages, clientId, isHost, settings, onLeave }: InnerProps) {
  const isDrawer = room.current_drawer_client_id === clientId;
  const correctGuessers = (room.correct_guessers ?? []) as unknown as string[];

  const startGameCall = useServerFn(startGameFn);
  const pickWordCall = useServerFn(pickWordFn);
  const submitGuessCall = useServerFn(submitGuessFn);
  const tickCall = useServerFn(tickRoundFn);
  const advanceCall = useServerFn(advanceRoundFn);
  const playAgainCall = useServerFn(playAgainFn);
  const updateSettingsCall = useServerFn(updateSettingsFn);
  const leaveCall = useServerFn(leaveRoomFn);
  const getDrawerStateCall = useServerFn(getDrawerStateFn);
  const kickCall = useServerFn(kickPlayerFn);
  const voteKickCall = useServerFn(voteKickFn);
  const setCustomWordsCall = useServerFn(setCustomWordsFn);

  // Drawer-only secret state fetched from the server.
  const [drawerWordOptions, setDrawerWordOptions] = useState<string[] | null>(null);
  const [drawerWord, setDrawerWord] = useState<string | null>(null);

  useEffect(() => {
    if (!isDrawer) {
      setDrawerWordOptions(null);
      setDrawerWord(null);
      return;
    }
    if (room.status === "choosing") {
      getDrawerStateCall({ data: { roomId: room.id, clientId } })
        .then((s) => {
          setDrawerWordOptions(s.wordOptions ?? null);
          setDrawerWord(null);
        })
        .catch(() => {});
    } else if (room.status === "drawing") {
      getDrawerStateCall({ data: { roomId: room.id, clientId } })
        .then((s) => {
          setDrawerWord(s.currentWord ?? null);
          setDrawerWordOptions(null);
        })
        .catch(() => {});
    } else {
      setDrawerWordOptions(null);
      setDrawerWord(null);
    }
  }, [isDrawer, room.status, room.id, room.current_drawer_client_id, clientId, getDrawerStateCall]);

  const { strokes, addStroke, clear, undo, reset } = useDrawing({
    roomId: room.id,
    clientId,
    isDrawer,
    drawerClientId: room.current_drawer_client_id,
  });

  // reset canvas on round change
  const lastDrawerRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastDrawerRef.current !== room.current_drawer_client_id) {
      lastDrawerRef.current = room.current_drawer_client_id;
      reset();
    }
  }, [room.current_drawer_client_id, reset]);

  // ---- HOST GAME LOOP ----------------------------------------------------
  const hostToken = useMemo(() => (isHost ? getHostToken(room.id) : null), [isHost, room.id]);

  useEffect(() => {
    if (!isHost || !hostToken) return;
    if (room.status !== "drawing") return;
    const id = setInterval(() => {
      tickCall({ data: { roomId: room.id, hostToken } }).catch(() => {});
    }, 1000);
    return () => clearInterval(id);
  }, [isHost, hostToken, room.status, room.id, tickCall]);

  useEffect(() => {
    if (!isHost || !hostToken) return;
    if (room.status !== "round_end") return;
    const id = setTimeout(() => {
      advanceCall({ data: { roomId: room.id, hostToken } }).catch(() => {});
    }, 5000);
    return () => clearTimeout(id);
  }, [isHost, hostToken, room.status, room.id, advanceCall]);

  // ---- ACTIONS -----------------------------------------------------------
  async function handleStart() {
    if (!isHost || !hostToken) return;
    if (players.length < 2) {
      alert("Need at least 2 players to start.");
      return;
    }
    try {
      await startGameCall({ data: { roomId: room.id, hostToken } });
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function handlePickWord(word: string) {
    if (!isDrawer || room.status !== "choosing") return;
    try {
      await pickWordCall({ data: { roomId: room.id, clientId, word } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleSend(text: string) {
    try {
      await submitGuessCall({ data: { roomId: room.id, clientId, text } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleLeave() {
    try {
      await leaveCall({ data: { roomId: room.id, clientId } });
    } catch {
      /* ignore */
    }
    onLeave();
  }

  async function handlePlayAgain() {
    if (!isHost || !hostToken) return;
    try {
      await playAgainCall({ data: { roomId: room.id, hostToken } });
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function handleUpdateSetting<K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) {
    if (!isHost || !hostToken) return;
    const next: RoomSettings = { ...settings, [key]: value };
    try {
      await updateSettingsCall({ data: { roomId: room.id, hostToken, settings: next } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleTogglePublic(isPublic: boolean) {
    if (!isHost || !hostToken) return;
    try {
      await updateSettingsCall({ data: { roomId: room.id, hostToken, settings, isPublic } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleKick(targetClientId: string) {
    if (!isHost || !hostToken) return;
    if (!confirm("Kick this player?")) return;
    try {
      await kickCall({ data: { roomId: room.id, hostToken, targetClientId } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleVoteKick(targetClientId: string) {
    try {
      await voteKickCall({ data: { roomId: room.id, voterClientId: clientId, targetClientId } });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleSetCustomWords(words: string[]) {
    if (!isHost || !hostToken) return;
    try {
      await setCustomWordsCall({ data: { roomId: room.id, hostToken, words } });
    } catch (e) {
      console.error(e);
    }
  }

  // ---- DRAWING UI STATE --------------------------------------------------
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(8);
  const [eraser, setEraser] = useState(false);
  const [copied, setCopied] = useState(false);

  const drawer = players.find((p) => p.client_id === room.current_drawer_client_id);
  const hasGuessed = correctGuessers.includes(clientId);
  const canDraw = isDrawer && room.status === "drawing";


  // Timer
  const [timeLeft, setTimeLeft] = useState(0);
  useEffect(() => {
    if (!room.round_ends_at || room.status !== "drawing") {
      setTimeLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((new Date(room.round_ends_at!).getTime() - Date.now()) / 1000));
      setTimeLeft(left);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room.round_ends_at, room.status]);

  const copyLink = useCallback(() => {
    const url = `${window.location.origin}/r/${room.code}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [room.code]);

  return (
    <div className="min-h-screen px-3 md:px-6 py-4 md:py-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-2 mb-4">
        <Link to="/" className="font-display text-2xl">
          <span className="text-primary">Skri</span>
          <span className="text-fun-pink">bl</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={copyLink}
            className="flex items-center gap-1 px-3 py-1.5 bg-card chunky-sm press text-sm"
          >
            {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
            <span className="font-display tracking-widest">{room.code}</span>
          </button>
          <button
            onClick={handleLeave}
            className="px-3 py-1.5 bg-destructive text-destructive-foreground chunky-sm press text-sm"
          >
            Leave
          </button>
        </div>
      </header>

      {/* Game HUD */}
      {room.status !== "lobby" && room.status !== "game_over" && (
        <div className="bg-card chunky px-4 py-3 mb-4 flex flex-wrap items-center gap-4">
          <span className="font-display text-sm bg-secondary px-2 py-0.5 rounded">
            Round {room.current_round}/{settings.rounds}
          </span>
          <span className="flex items-center gap-1 font-display text-sm">
            <Clock size={14} /> {room.status === "drawing" ? `${timeLeft}s` : "—"}
          </span>
          <span className="text-sm text-muted-foreground">
            {drawer ? (isDrawer ? "You're drawing!" : `${drawer.name} is drawing`) : ""}
          </span>
          <div className="ml-auto font-display text-xl md:text-2xl tracking-[0.3em] uppercase">
            {isDrawer && drawerWord
              ? drawerWord
              : room.status === "drawing" && room.word_length
                ? renderMasked(room.word_length, (room.revealed_letters ?? []) as number[], null)
                : null}
            {!isDrawer && room.status === "drawing" && room.word_length && (
              <span className="ml-2 text-sm text-muted-foreground tracking-normal normal-case">
                ({room.word_length} letters)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="grid md:grid-cols-[220px_1fr_320px] gap-4">
        <div className="md:order-1">
          <PlayerList
            players={players}
            drawerClientId={room.current_drawer_client_id}
            hostClientId={room.host_client_id}
            correctGuessers={correctGuessers}
            myClientId={clientId}
            canKick={isHost}
            onKick={handleKick}
            kickVotes={(room.kick_votes ?? {}) as Record<string, string[]>}
            onVoteKick={handleVoteKick}
          />
        </div>

        <div className="md:order-2 space-y-3">
          <div className="relative">
            <DrawingCanvas
              strokes={strokes}
              canDraw={canDraw}
              color={color}
              size={size}
              eraser={eraser}
              onStroke={addStroke}
            />
            {room.status === "lobby" && (
              <LobbyOverlay
                isHost={isHost}
                playerCount={players.length}
                settings={settings}
                isPublic={!!room.is_public}
                customWords={((room.custom_words ?? []) as unknown) as string[]}
                onStart={handleStart}
                onUpdateSetting={handleUpdateSetting}
                onTogglePublic={handleTogglePublic}
                onSetCustomWords={handleSetCustomWords}
              />
            )}
            {room.status === "choosing" && (
              <ChoosingOverlay
                isDrawer={isDrawer}
                drawerName={drawer?.name}
                options={drawerWordOptions ?? []}
                onPick={handlePickWord}
              />
            )}
            {room.status === "round_end" && (
              <RoundEndOverlay
                word={isDrawer ? (drawerWord ?? "") : ""}
                players={players}
              />
            )}
            {room.status === "game_over" && (
              <GameOverOverlay players={players} isHost={isHost} onPlayAgain={handlePlayAgain} />
            )}
          </div>
          {canDraw && (
            <DrawingToolbar
              color={color}
              size={size}
              eraser={eraser}
              onColor={setColor}
              onSize={setSize}
              onEraser={setEraser}
              onUndo={undo}
              onClear={clear}
            />
          )}
        </div>

        <div className="md:order-3 h-[500px] md:h-auto">
          <ChatPanel
            messages={messages}
            players={players}
            myClientId={clientId}
            drawerClientId={room.current_drawer_client_id}
            hasGuessed={hasGuessed}
            onSend={handleSend}
          />
        </div>
      </div>
    </div>
  );
}

// ---- Overlays ------------------------------------------------------------

function LobbyOverlay({
  isHost,
  playerCount,
  settings,
  isPublic,
  customWords,
  onStart,
  onUpdateSetting,
  onTogglePublic,
  onSetCustomWords,
}: {
  isHost: boolean;
  playerCount: number;
  settings: RoomSettings;
  isPublic: boolean;
  customWords: string[];
  onStart: () => void;
  onUpdateSetting: <K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) => void;
  onTogglePublic: (v: boolean) => void;
  onSetCustomWords: (words: string[]) => void;
}) {
  const [wordsText, setWordsText] = useState(customWords.join(", "));
  useEffect(() => {
    setWordsText(customWords.join(", "));
  }, [customWords]);
  return (
    <Overlay>
      <h2 className="font-display text-3xl flex items-center gap-2">
        <Crown className="text-primary" /> Lobby
      </h2>
      <p className="text-muted-foreground">Share the room code with your friends. Game starts when the host clicks Play.</p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm w-full max-w-2xl">
        <Setting label="Rounds" value={settings.rounds} min={2} max={10} disabled={!isHost} onChange={(v) => onUpdateSetting("rounds", v)} />
        <Setting label="Draw time" suffix="s" value={settings.drawTime} min={15} max={240} step={15} disabled={!isHost} onChange={(v) => onUpdateSetting("drawTime", v)} />
        <Setting label="Word options" value={settings.wordCount} min={1} max={5} disabled={!isHost} onChange={(v) => onUpdateSetting("wordCount", v)} />
        <Setting label="Hints" value={settings.hints} min={0} max={5} disabled={!isHost} onChange={(v) => onUpdateSetting("hints", v)} />
        <Setting label="Max players" value={settings.maxPlayers} min={2} max={20} disabled={!isHost} onChange={(v) => onUpdateSetting("maxPlayers", v)} />
        <div className="bg-card chunky-sm p-3">
          <div className="text-xs font-display uppercase text-muted-foreground">Category</div>
          <select
            disabled={!isHost}
            value={settings.category}
            onChange={(e) => onUpdateSetting("category", e.target.value as WordCategory)}
            className="mt-1 w-full px-2 py-1 ink-border rounded bg-white font-display capitalize disabled:opacity-50"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="bg-card chunky-sm p-3">
          <div className="text-xs font-display uppercase text-muted-foreground">Word mode</div>
          <select
            disabled={!isHost}
            value={settings.wordMode}
            onChange={(e) => onUpdateSetting("wordMode", e.target.value as RoomSettings["wordMode"])}
            className="mt-1 w-full px-2 py-1 ink-border rounded bg-white font-display capitalize disabled:opacity-50"
          >
            <option value="normal">Normal</option>
            <option value="hidden">Hidden (no length / hints)</option>
            <option value="combination">Combination (two-word)</option>
          </select>
        </div>
      </div>

      <div className="w-full max-w-2xl bg-card chunky-sm p-3 text-left">
        <div className="text-xs font-display uppercase text-muted-foreground mb-1">
          Custom words {customWords.length > 0 && <span className="normal-case">({customWords.length} saved)</span>}
        </div>
        <textarea
          disabled={!isHost}
          value={wordsText}
          onChange={(e) => setWordsText(e.target.value)}
          placeholder="comma-separated: dragon, pizza, robot, sunset…"
          rows={2}
          maxLength={2000}
          className="w-full px-2 py-1 ink-border rounded bg-white font-sans text-sm disabled:opacity-60"
        />
        {isHost && (
          <div className="flex justify-end mt-1">
            <button
              onClick={() => {
                const list = wordsText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
                onSetCustomWords(list);
              }}
              className="px-3 py-1 text-xs chunky-sm bg-primary text-primary-foreground press font-display"
            >
              Save words
            </button>
          </div>
        )}
      </div>

      <button
        disabled={!isHost}
        onClick={() => onTogglePublic(!isPublic)}
        className="inline-flex items-center gap-2 px-3 py-1.5 chunky-sm bg-card press text-sm disabled:opacity-60"
      >
        {isPublic ? <Globe size={14} className="text-success" /> : <Lock size={14} />}
        {isPublic ? "Public — anyone can quick-join" : "Private — invite only"}
      </button>
      {isHost ? (
        <button
          onClick={onStart}
          disabled={playerCount < 2}
          className="px-6 h-12 bg-primary text-primary-foreground chunky press font-display text-lg disabled:opacity-50"
        >
          {playerCount < 2 ? "Need 2+ players" : "Start game"}
        </button>
      ) : (
        <p className="font-display text-lg">Waiting for the host to start…</p>
      )}
    </Overlay>
  );
}

function Setting({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="bg-card chunky-sm p-3">
      <div className="text-xs font-display uppercase text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2 mt-1">
        <button
          disabled={disabled || value <= min}
          onClick={() => onChange(value - step)}
          className="w-7 h-7 ink-border rounded press bg-white disabled:opacity-30"
        >
          −
        </button>
        <span className="flex-1 text-center font-display text-lg">
          {value}
          {suffix}
        </span>
        <button
          disabled={disabled || value >= max}
          onClick={() => onChange(value + step)}
          className="w-7 h-7 ink-border rounded press bg-white disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  );
}

function ChoosingOverlay({
  isDrawer,
  drawerName,
  options,
  onPick,
}: {
  isDrawer: boolean;
  drawerName?: string;
  options: string[];
  onPick: (w: string) => void;
}) {
  return (
    <Overlay>
      {isDrawer ? (
        <>
          <h2 className="font-display text-3xl">Pick a word</h2>
          <div className="flex flex-wrap justify-center gap-3">
            {options.length === 0 ? (
              <Loader2 className="animate-spin" />
            ) : (
              options.map((w) => (
                <button
                  key={w}
                  onClick={() => onPick(w)}
                  className="px-5 py-3 bg-primary text-primary-foreground font-display text-xl chunky press capitalize"
                >
                  {w}
                </button>
              ))
            )}
          </div>
        </>
      ) : (
        <h2 className="font-display text-2xl text-center">
          {drawerName ?? "Drawer"} is choosing a word…
        </h2>
      )}
    </Overlay>
  );
}

function RoundEndOverlay({ word, players }: { word: string; players: { name: string; score: number; color: string }[] }) {
  const sorted = [...players].sort((a, b) => b.score - a.score).slice(0, 5);
  return (
    <Overlay>
      <h2 className="font-display text-3xl">Round over!</h2>
      {word ? (
        <p className="text-lg">
          The word was <span className="font-display text-primary capitalize">{word}</span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Check chat to see the word.</p>
      )}
      <ul className="space-y-1 text-sm">
        {sorted.map((p) => (
          <li key={p.name} className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full ink-border" style={{ background: p.color }} />
            <span className="flex-1">{p.name}</span>
            <span className="font-display">{p.score}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">Next round in a few seconds…</p>
    </Overlay>
  );
}

function GameOverOverlay({
  players,
  isHost,
  onPlayAgain,
}: {
  players: { name: string; score: number; color: string; client_id: string }[];
  isHost: boolean;
  onPlayAgain: () => void;
}) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const winner = sorted[0];

  return (
    <Overlay>
      <Trophy size={48} className="text-primary" />
      <h2 className="font-display text-4xl">{winner?.name ?? "Nobody"} wins!</h2>
      <ul className="w-full max-w-xs space-y-1">
        {sorted.map((p, i) => (
          <li
            key={p.client_id}
            className={`flex items-center gap-2 px-3 py-2 chunky-sm bg-card ${i === 0 ? "bg-secondary" : ""}`}
          >
            <span className="font-display w-6">#{i + 1}</span>
            <span className="w-3 h-3 rounded-full ink-border" style={{ background: p.color }} />
            <span className="flex-1">{p.name}</span>
            <span className="font-display">{p.score}</span>
          </li>
        ))}
      </ul>
      {isHost && (
        <button
          onClick={onPlayAgain}
          className="px-6 h-12 bg-primary text-primary-foreground chunky press font-display text-lg"
        >
          Play again
        </button>
      )}
      <Link
        to="/history"
        className="inline-flex items-center gap-2 px-4 py-2 bg-card chunky-sm press text-sm font-display"
      >
        <Trophy size={14} className="text-primary" /> View game history
      </Link>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 bg-card/95 backdrop-blur-sm chunky flex flex-col items-center justify-center gap-4 p-6 text-center">
      {children}
    </div>
  );
}

function renderMasked(
  length: number,
  revealed: Array<{ i: number; c: string }> | number[],
  _unused: unknown,
): string {
  const map = new Map<number, string>();
  for (const r of revealed as Array<{ i: number; c: string } | number>) {
    if (typeof r === "object" && r && "i" in r) map.set(r.i, (r.c ?? "_").toUpperCase());
  }
  const out: string[] = [];
  for (let i = 0; i < length; i++) out.push(map.get(i) ?? "_");
  return out.join(" ");
}

