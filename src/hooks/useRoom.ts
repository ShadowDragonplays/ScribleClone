import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Room = Database["public"]["Tables"]["rooms"]["Row"];
export type Player = Database["public"]["Tables"]["players"]["Row"];
export type Message = Database["public"]["Tables"]["messages"]["Row"];

import type { WordCategory, WordMode } from "@/lib/words";
export interface RoomSettings {
  maxPlayers: number;
  rounds: number;
  drawTime: number;
  wordCount: number;
  hints: number;
  category: WordCategory;
  wordMode: WordMode;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  rounds: 3,
  drawTime: 80,
  wordCount: 3,
  hints: 2,
  category: "all",
  wordMode: "normal",
};

export function useRoom(code: string | undefined) {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const roomIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setLoading(true);

    (async () => {
      const { data: r, error: e } = await supabase
        .from("rooms")
        .select("*")
        .eq("code", code.toUpperCase())
        .maybeSingle();
      if (cancelled) return;
      if (e || !r) {
        setError("Room not found");
        setLoading(false);
        return;
      }
      setRoom(r);
      roomIdRef.current = r.id;
      const [{ data: ps }, { data: ms }] = await Promise.all([
        supabase.from("players").select("*").eq("room_id", r.id).order("joined_at"),
        supabase.from("messages").select("*").eq("room_id", r.id).order("created_at").limit(200),
      ]);
      if (cancelled) return;
      setPlayers(ps ?? []);
      setMessages(ms ?? []);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [code]);

  useEffect(() => {
    if (!room?.id) return;
    const roomId = room.id;
    const ch = supabase
      .channel(`room:${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          setRoom(payload.new as Room);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `room_id=eq.${roomId}` },
        (payload) => {
          setPlayers((prev) => {
            if (payload.eventType === "INSERT") {
              const n = payload.new as Player;
              return prev.some((p) => p.id === n.id) ? prev : [...prev, n];
            }
            if (payload.eventType === "UPDATE") {
              const n = payload.new as Player;
              return prev.map((p) => (p.id === n.id ? n : p));
            }
            if (payload.eventType === "DELETE") {
              const o = payload.old as Player;
              return prev.filter((p) => p.id !== o.id);
            }
            return prev;
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [room?.id]);

  return { room, players, messages, loading, error, setMessages };
}
