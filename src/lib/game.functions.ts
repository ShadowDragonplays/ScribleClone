// All game-state mutations live here as server functions so word answers,
// host privileges, and scores are validated server-side using the service
// role. Players can no longer cheat by hitting the Data API directly.
import { createServerFn } from "@tanstack/react-start";
import {
  pickWordOptionsFor,
  normalizeGuess,
  distance,
  pickRevealIndices,
  ALL_WORD_MODES,
  type WordCategory,
  type WordMode,
} from "./words";

export interface Settings {
  maxPlayers: number;
  rounds: number;
  drawTime: number;
  wordCount: number;
  hints: number;
  category: WordCategory;
  wordMode: WordMode;
}

const DEFAULT_SETTINGS: Settings = {
  maxPlayers: 8,
  rounds: 3,
  drawTime: 80,
  wordCount: 3,
  hints: 2,
  category: "all",
  wordMode: "normal",
};

const VALID_CATEGORIES: WordCategory[] = [
  "all", "animals", "food", "objects", "nature", "sports", "vehicles", "fantasy",
];

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function genCode(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clampName(n: string) {
  const t = (n ?? "").trim().slice(0, 24);
  return t || `Player${Math.floor(Math.random() * 1000)}`;
}

function sanitizeSettings(s: Partial<Settings> | undefined): Settings {
  const base = { ...DEFAULT_SETTINGS, ...(s ?? {}) };
  const cat = VALID_CATEGORIES.includes(base.category as WordCategory)
    ? (base.category as WordCategory)
    : "all";
  const mode = ALL_WORD_MODES.includes(base.wordMode as WordMode)
    ? (base.wordMode as WordMode)
    : "normal";
  return {
    maxPlayers: Math.max(2, Math.min(20, (base.maxPlayers as number) | 0)),
    rounds: Math.max(2, Math.min(10, (base.rounds as number) | 0)),
    drawTime: Math.max(15, Math.min(240, (base.drawTime as number) | 0)),
    wordCount: Math.max(1, Math.min(5, (base.wordCount as number) | 0)),
    hints: Math.max(0, Math.min(5, (base.hints as number) | 0)),
    category: cat,
    wordMode: mode,
  };
}

function sanitizeCustomWords(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const w = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (w.length < 1 || w.length > 40) continue;
    if (seen.has(w)) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= 100) break;
  }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function verifyHost(admin: any, roomId: string, hostToken: string) {
  const { data } = await admin
    .from("room_secrets")
    .select("host_token")
    .eq("room_id", roomId)
    .maybeSingle();
  return !!data && data.host_token === hostToken;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function startTurn(admin: any, roomId: string, order: string[], roundNum: number, settings: Settings) {
  const drawerId = order[0];
  const { data: roomRow } = await admin
    .from("rooms")
    .select("custom_words")
    .eq("id", roomId)
    .maybeSingle();
  const custom = sanitizeCustomWords(roomRow?.custom_words);
  const options = pickWordOptionsFor(settings.wordCount, settings.category, settings.wordMode, custom);
  await admin
    .from("rooms")
    .update({
      status: "choosing",
      current_round: roundNum,
      drawer_order: order,
      current_drawer_client_id: drawerId,
      round_started_at: null,
      round_ends_at: null,
      correct_guessers: [],
      word_length: null,
      revealed_letters: [],
      kick_votes: {},
    })
    .eq("id", roomId);
  await admin
    .from("room_secrets")
    .update({ current_word: null, word_options: options })
    .eq("room_id", roomId);
  const { data: drawer } = await admin
    .from("players")
    .select("name")
    .eq("room_id", roomId)
    .eq("client_id", drawerId)
    .maybeSingle();
  await admin.from("messages").insert({
    room_id: roomId,
    kind: "system",
    text: `Round ${roundNum} — ${drawer?.name ?? "Player"} is drawing!`,
  });
}

export const createRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d: { clientId: string; name: string; color: string; settings?: Partial<Settings>; isPublic?: boolean }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const name = clampName(data.name);
    const color = data.color || "#fbbf24";
    let code = genCode();
    for (let i = 0; i < 5; i++) {
      const { data: ex } = await supabaseAdmin.from("rooms").select("id").eq("code", code).maybeSingle();
      if (!ex) break;
      code = genCode();
    }
    const settings = sanitizeSettings(data.settings);
    const { data: room, error } = await supabaseAdmin
      .from("rooms")
      .insert({
        code,
        host_client_id: data.clientId,
        status: "lobby",
        is_public: !!data.isPublic,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        settings: settings as any,
      })
      .select()
      .single();
    if (error || !room) throw new Error(error?.message ?? "Could not create room");
    const { data: secret, error: se } = await supabaseAdmin
      .from("room_secrets")
      .insert({ room_id: room.id })
      .select("host_token")
      .single();
    if (se || !secret) throw new Error("Could not init secret");
    await supabaseAdmin.from("players").insert({
      room_id: room.id,
      client_id: data.clientId,
      name,
      color,
      is_host: true,
    });
    return { code: room.code, roomId: room.id, hostToken: secret.host_token as string };
  });

export const joinRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; clientId: string; name: string; color: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const name = clampName(data.name);
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("*")
      .eq("code", data.code.toUpperCase())
      .maybeSingle();
    if (!room) throw new Error("Room not found");
    // enforce max players (don't block re-joining existing client_id)
    const { data: existing } = await supabaseAdmin
      .from("players")
      .select("client_id")
      .eq("room_id", room.id);
    const settings = ((room.settings ?? DEFAULT_SETTINGS) as unknown) as Settings;
    const already = (existing ?? []).some((p) => p.client_id === data.clientId);
    if (!already && (existing?.length ?? 0) >= settings.maxPlayers) {
      throw new Error("Room is full");
    }
    await supabaseAdmin.from("players").upsert(
      {
        room_id: room.id,
        client_id: data.clientId,
        name,
        color: data.color || "#fbbf24",
        is_host: room.host_client_id === data.clientId,
      },
      { onConflict: "room_id,client_id" }
    );
    return { code: room.code, roomId: room.id };
  });

export const quickJoinFn = createServerFn({ method: "POST" })
  .inputValidator((d: { clientId: string; name: string; color: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rooms } = await supabaseAdmin
      .from("rooms")
      .select("*")
      .eq("is_public", true)
      .in("status", ["lobby", "choosing", "drawing", "round_end"])
      .order("created_at", { ascending: false })
      .limit(20);
    for (const room of rooms ?? []) {
      const { data: ps } = await supabaseAdmin
        .from("players")
        .select("client_id")
        .eq("room_id", room.id);
      const settings = ((room.settings ?? DEFAULT_SETTINGS) as unknown) as Settings;
      if ((ps?.length ?? 0) < settings.maxPlayers) {
        const name = clampName(data.name);
        await supabaseAdmin.from("players").upsert(
          {
            room_id: room.id,
            client_id: data.clientId,
            name,
            color: data.color || "#fbbf24",
            is_host: room.host_client_id === data.clientId,
          },
          { onConflict: "room_id,client_id" }
        );
        return { code: room.code as string, roomId: room.id as string };
      }
    }
    throw new Error("No public rooms with space — create one!");
  });

export const updateSettingsFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string; settings: Partial<Settings>; isPublic?: boolean }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const clean = sanitizeSettings(data.settings);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const patch: any = { settings: clean as any };
    if (typeof data.isPublic === "boolean") patch.is_public = data.isPublic;
    await supabaseAdmin.from("rooms").update(patch).eq("id", data.roomId);
    return { ok: true };
  });

export const startGameFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("settings")
      .eq("id", data.roomId)
      .maybeSingle();
    const { data: players } = await supabaseAdmin
      .from("players")
      .select("client_id")
      .eq("room_id", data.roomId);
    if (!players || players.length < 2) throw new Error("Need 2+ players");
    const settings = sanitizeSettings(((room?.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
    const order = shuffle(players.map((p) => p.client_id as string));
    await startTurn(supabaseAdmin, data.roomId, order, 1, settings);
    return { ok: true };
  });

export const getDrawerStateFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; clientId: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("current_drawer_client_id")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room || room.current_drawer_client_id !== data.clientId) {
      return { wordOptions: null as string[] | null, currentWord: null as string | null };
    }
    const { data: secret } = await supabaseAdmin
      .from("room_secrets")
      .select("current_word, word_options")
      .eq("room_id", data.roomId)
      .maybeSingle();
    return {
      wordOptions: (secret?.word_options ?? null) as string[] | null,
      currentWord: (secret?.current_word ?? null) as string | null,
    };
  });

export const pickWordFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; clientId: string; word: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("current_drawer_client_id, status, settings")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room || room.current_drawer_client_id !== data.clientId || room.status !== "choosing") {
      throw new Error("Not allowed");
    }
    const { data: secret } = await supabaseAdmin
      .from("room_secrets")
      .select("word_options")
      .eq("room_id", data.roomId)
      .maybeSingle();
    const options = (secret?.word_options ?? []) as string[];
    if (!options.includes(data.word)) throw new Error("Invalid word");
    const settings = sanitizeSettings(((room.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
    const now = new Date();
    const ends = new Date(now.getTime() + settings.drawTime * 1000);
    await supabaseAdmin
      .from("room_secrets")
      .update({ current_word: data.word, word_options: null })
      .eq("room_id", data.roomId);
    await supabaseAdmin
      .from("rooms")
      .update({
        status: "drawing",
        round_started_at: now.toISOString(),
        round_ends_at: ends.toISOString(),
        // Hidden mode: don't leak length to guessers
        word_length: settings.wordMode === "hidden" ? null : data.word.length,
        revealed_letters: [],
      })
      .eq("id", data.roomId);
    return { ok: true };
  });

export const submitGuessFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; clientId: string; text: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const text = (data.text ?? "").trim().slice(0, 500);
    if (!text) return { ok: false, kind: "ignored" };
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("*")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room) throw new Error("Room not found");
    const { data: me } = await supabaseAdmin
      .from("players")
      .select("*")
      .eq("room_id", data.roomId)
      .eq("client_id", data.clientId)
      .maybeSingle();
    if (!me) throw new Error("Not in room");
    const correctGuessers = ((room.correct_guessers ?? []) as unknown) as string[];
    const settings = sanitizeSettings(((room.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
    const isDrawer = room.current_drawer_client_id === data.clientId;

    if (room.status === "drawing" && !isDrawer && !correctGuessers.includes(data.clientId)) {
      const { data: secret } = await supabaseAdmin
        .from("room_secrets")
        .select("current_word")
        .eq("room_id", data.roomId)
        .maybeSingle();
      const word = (secret?.current_word ?? null) as string | null;
      if (word) {
        const guess = normalizeGuess(text);
        const answer = normalizeGuess(word);
        if (guess === answer) {
          const timeLeft = room.round_ends_at
            ? Math.max(0, (new Date(room.round_ends_at).getTime() - Date.now()) / 1000)
            : 0;
          const guessPoints = 50 + Math.floor((timeLeft / settings.drawTime) * 200);
          const drawerPoints = 30;
          await supabaseAdmin.from("players").update({ score: me.score + guessPoints }).eq("id", me.id);
          if (room.current_drawer_client_id) {
            const { data: drawer } = await supabaseAdmin
              .from("players")
              .select("*")
              .eq("room_id", data.roomId)
              .eq("client_id", room.current_drawer_client_id)
              .maybeSingle();
            if (drawer) {
              await supabaseAdmin
                .from("players")
                .update({ score: drawer.score + drawerPoints })
                .eq("id", drawer.id);
            }
          }
          await supabaseAdmin
            .from("rooms")
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .update({ correct_guessers: [...correctGuessers, data.clientId] as any })
            .eq("id", data.roomId);
          await supabaseAdmin.from("messages").insert({
            room_id: data.roomId,
            player_client_id: data.clientId,
            player_name: me.name,
            player_color: me.color,
            kind: "correct",
            text: "guessed the word!",
          });
          return { ok: true, kind: "correct" as const };
        }
        if (distance(guess, answer) <= 1 && answer.length > 3) {
          await supabaseAdmin.from("messages").insert({
            room_id: data.roomId,
            player_client_id: data.clientId,
            player_name: me.name,
            player_color: me.color,
            kind: "close",
            text,
          });
          return { ok: true, kind: "close" as const };
        }
      }
    }
    // ordinary chat: server stamps name/color so they can't be spoofed
    await supabaseAdmin.from("messages").insert({
      room_id: data.roomId,
      player_client_id: data.clientId,
      player_name: me.name,
      player_color: me.color,
      kind: "chat",
      text,
    });
    return { ok: true, kind: "chat" as const };
  });

export const tickRoundFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("*")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room || room.status !== "drawing") return { ok: true };
    const settings = sanitizeSettings(((room.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
    const { data: players } = await supabaseAdmin
      .from("players")
      .select("client_id")
      .eq("room_id", data.roomId);
    const correctGuessers = ((room.correct_guessers ?? []) as unknown) as string[];
    const otherPlayers = (players ?? []).filter((p) => p.client_id !== room.current_drawer_client_id);
    const everyoneGuessed = otherPlayers.length > 0 &&
      otherPlayers.every((p) => correctGuessers.includes(p.client_id as string));
    const expired = !!room.round_ends_at && Date.now() >= new Date(room.round_ends_at).getTime();

    // Reveal letters over time based on elapsed fraction of the round (skipped in hidden mode).
    if (settings.wordMode !== "hidden" && settings.hints > 0 && room.round_started_at && room.round_ends_at && !expired) {
      const startMs = new Date(room.round_started_at).getTime();
      const endMs = new Date(room.round_ends_at).getTime();
      const total = Math.max(1, endMs - startMs);
      const elapsed = Math.max(0, Date.now() - startMs);
      const frac = Math.min(1, elapsed / total);
      const target = Math.min(settings.hints, Math.floor(frac * (settings.hints + 1)));
      const already = ((room.revealed_letters ?? []) as unknown) as { i: number; c: string }[];
      if (target > already.length) {
        const { data: secret } = await supabaseAdmin
          .from("room_secrets")
          .select("current_word")
          .eq("room_id", data.roomId)
          .maybeSingle();
        const word = (secret?.current_word ?? "") as string;
        if (word) {
          const idxs = pickRevealIndices(word, settings.hints).slice(0, target);
          const next = idxs.map((i) => ({ i, c: word[i] }));
          await supabaseAdmin
            .from("rooms")
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .update({ revealed_letters: next as any })
            .eq("id", data.roomId);
        }
      }
    }


    if (expired || everyoneGuessed) {
      const { data: secret } = await supabaseAdmin
        .from("room_secrets")
        .select("current_word")
        .eq("room_id", data.roomId)
        .maybeSingle();
      await supabaseAdmin.from("rooms").update({ status: "round_end" }).eq("id", data.roomId);
      await supabaseAdmin.from("messages").insert({
        room_id: data.roomId,
        kind: "system",
        text: `The word was: ${secret?.current_word ?? ""}`,
      });
    }
    return { ok: true };
  });

export const advanceRoundFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("*")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room) throw new Error("Not found");
    if (room.status !== "round_end") return { ok: true };
    const settings = sanitizeSettings(((room.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
    const remaining = [...(((room.drawer_order ?? []) as unknown) as string[])];
    remaining.shift();
    const { data: players } = await supabaseAdmin
      .from("players")
      .select("*")
      .eq("room_id", data.roomId);
    if (remaining.length === 0) {
      if (room.current_round >= settings.rounds) {
        await supabaseAdmin.from("rooms").update({ status: "game_over" }).eq("id", data.roomId);
        await supabaseAdmin.from("messages").insert({
          room_id: data.roomId,
          kind: "system",
          text: "Game over!",
        });
        const ranked = [...(players ?? [])].sort((a, b) => b.score - a.score);
        const { data: existing } = await supabaseAdmin
          .from("game_history")
          .select("id")
          .eq("room_id", data.roomId)
          .gte("finished_at", new Date(Date.now() - 5 * 60 * 1000).toISOString())
          .maybeSingle();
        if (!existing) {
          await supabaseAdmin.from("game_history").insert({
            room_id: data.roomId,
            room_code: room.code,
            total_rounds: room.current_round,
            winner_name: ranked[0]?.name ?? null,
            results: ranked.map((p) => ({
              client_id: p.client_id,
              name: p.name,
              color: p.color,
              score: p.score,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
            })) as any,
          });
        }
        return { ok: true };
      }
      const order = shuffle((players ?? []).map((p) => p.client_id as string));
      await startTurn(supabaseAdmin, data.roomId, order, room.current_round + 1, settings);
      return { ok: true };
    }
    await startTurn(supabaseAdmin, data.roomId, remaining, room.current_round, settings);
    return { ok: true };
  });

export const playAgainFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    await supabaseAdmin.from("players").update({ score: 0 }).eq("room_id", data.roomId);
    await supabaseAdmin
      .from("rooms")
      .update({
        status: "lobby",
        current_round: 0,
        current_drawer_client_id: null,
        drawer_order: [],
        correct_guessers: [],
        round_started_at: null,
        round_ends_at: null,
        word_length: null,
        revealed_letters: [],
      })
      .eq("id", data.roomId);
    await supabaseAdmin
      .from("room_secrets")
      .update({ current_word: null, word_options: null })
      .eq("room_id", data.roomId);
    return { ok: true };
  });

export const leaveRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; clientId: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("players")
      .delete()
      .eq("room_id", data.roomId)
      .eq("client_id", data.clientId);
    return { ok: true };
  });

export const kickPlayerFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string; targetClientId: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("host_client_id")
      .eq("id", data.roomId)
      .maybeSingle();
    if (!room) throw new Error("Room not found");
    if (room.host_client_id === data.targetClientId) throw new Error("Cannot kick host");
    const { data: target } = await supabaseAdmin
      .from("players")
      .select("name")
      .eq("room_id", data.roomId)
      .eq("client_id", data.targetClientId)
      .maybeSingle();
    await supabaseAdmin
      .from("players")
      .delete()
      .eq("room_id", data.roomId)
      .eq("client_id", data.targetClientId);
    if (target) {
      await supabaseAdmin.from("messages").insert({
        room_id: data.roomId,
        kind: "system",
        text: `${target.name} was kicked by the host.`,
      });
    }
    return { ok: true };
  });

// ----------------------------------------------------------------------
// Custom word list — host can add/remove their own words for the room.
// ----------------------------------------------------------------------
export const setCustomWordsFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; hostToken: string; words: string[] }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await verifyHost(supabaseAdmin, data.roomId, data.hostToken))) throw new Error("Forbidden");
    const cleaned = sanitizeCustomWords(data.words);
    await supabaseAdmin
      .from("rooms")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update({ custom_words: cleaned as any } as any)
      .eq("id", data.roomId);
    return { ok: true, words: cleaned };
  });

// ----------------------------------------------------------------------
// Votekick — any non-target player can vote. A strict majority of the
// non-target players kicks the target. Votes reset every new turn.
// ----------------------------------------------------------------------
export const voteKickFn = createServerFn({ method: "POST" })
  .inputValidator((d: { roomId: string; voterClientId: string; targetClientId: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.voterClientId === data.targetClientId) throw new Error("Cannot vote for yourself");
    const { data: room } = await supabaseAdmin
      .from("rooms")
      .select("id, host_client_id, kick_votes")
      .eq("id", data.roomId)
      .maybeSingle();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawRoom = room as any;
    if (!rawRoom) throw new Error("Room not found");
    if (rawRoom.host_client_id === data.targetClientId) throw new Error("Cannot vote-kick the host");

    const { data: players } = await supabaseAdmin
      .from("players")
      .select("client_id, name")
      .eq("room_id", data.roomId);
    const allIds = (players ?? []).map((p) => p.client_id as string);
    if (!allIds.includes(data.voterClientId)) throw new Error("Not in room");
    if (!allIds.includes(data.targetClientId)) throw new Error("Target not in room");

    const votes = (rawRoom.kick_votes ?? {}) as Record<string, string[]>;
    const existing = new Set(votes[data.targetClientId] ?? []);
    existing.add(data.voterClientId);
    const eligible = allIds.filter((id) => id !== data.targetClientId);
    const threshold = Math.floor(eligible.length / 2) + 1;
    const count = existing.size;

    if (count >= threshold) {
      // Kick: remove player and clear votes for them.
      const target = (players ?? []).find((p) => p.client_id === data.targetClientId);
      await supabaseAdmin
        .from("players")
        .delete()
        .eq("room_id", data.roomId)
        .eq("client_id", data.targetClientId);
      const newVotes = { ...votes };
      delete newVotes[data.targetClientId];
      await supabaseAdmin
        .from("rooms")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update({ kick_votes: newVotes as any } as any)
        .eq("id", data.roomId);
      await supabaseAdmin.from("messages").insert({
        room_id: data.roomId,
        kind: "system",
        text: `${target?.name ?? "A player"} was vote-kicked (${count}/${eligible.length}).`,
      });
      return { ok: true, kicked: true, votes: count, threshold };
    }

    const newVotes = { ...votes, [data.targetClientId]: Array.from(existing) };
    await supabaseAdmin
      .from("rooms")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update({ kick_votes: newVotes as any } as any)
      .eq("id", data.roomId);
    const target = (players ?? []).find((p) => p.client_id === data.targetClientId);
    const voter = (players ?? []).find((p) => p.client_id === data.voterClientId);
    await supabaseAdmin.from("messages").insert({
      room_id: data.roomId,
      kind: "system",
      text: `${voter?.name ?? "Someone"} voted to kick ${target?.name ?? "a player"} (${count}/${threshold}).`,
    });
    return { ok: true, kicked: false, votes: count, threshold };
  });

// ----------------------------------------------------------------------
// Public room browser — lists open public rooms with available slots.
// ----------------------------------------------------------------------
export const listPublicRoomsFn = createServerFn({ method: "GET" })
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rooms } = await supabaseAdmin
      .from("rooms")
      .select("id, code, status, settings, current_round, created_at")
      .eq("is_public", true)
      .in("status", ["lobby", "choosing", "drawing", "round_end"])
      .order("created_at", { ascending: false })
      .limit(30);
    const out: Array<{
      code: string;
      status: string;
      currentRound: number;
      playerCount: number;
      maxPlayers: number;
      rounds: number;
      category: string;
    }> = [];
    for (const r of rooms ?? []) {
      const { count } = await supabaseAdmin
        .from("players")
        .select("id", { count: "exact", head: true })
        .eq("room_id", r.id);
      const settings = sanitizeSettings(((r.settings ?? DEFAULT_SETTINGS) as unknown) as Partial<Settings>);
      const playerCount = count ?? 0;
      if (playerCount >= settings.maxPlayers) continue;
      out.push({
        code: r.code as string,
        status: r.status as string,
        currentRound: r.current_round as number,
        playerCount,
        maxPlayers: settings.maxPlayers,
        rounds: settings.rounds,
        category: settings.category,
      });
      if (out.length >= 12) break;
    }
    return out;
  });

