import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Stroke {
  id: string;
  color: string;
  size: number;
  points: { x: number; y: number }[];
  eraser?: boolean;
}

interface UseDrawingArgs {
  roomId: string | null;
  clientId: string;
  isDrawer: boolean;
  // Public client_id of whoever is currently authorised to draw. Every
  // incoming broadcast must claim to be from this id, otherwise we drop it.
  // Realtime broadcast has no server-side sender auth, so this is the best
  // we can do without proxying every stroke through a server function.
  drawerClientId: string | null;
}

// Manages drawing strokes + realtime broadcast for canvas sync.
export function useDrawing({ roomId, clientId, isDrawer, drawerClientId }: UseDrawingArgs) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  strokesRef.current = strokes;
  const drawerRef = useRef<string | null>(drawerClientId);
  drawerRef.current = drawerClientId;

  const fromCurrentDrawer = (from: unknown) =>
    typeof from === "string" && from.length > 0 && from === drawerRef.current;

  useEffect(() => {
    if (!roomId) return;
    const ch = supabase.channel(`draw:${roomId}`, { config: { broadcast: { self: false } } });

    ch.on("broadcast", { event: "stroke" }, ({ payload }) => {
      const p = payload as { from?: string; stroke?: Stroke };
      if (!p?.stroke || !fromCurrentDrawer(p.from)) return;
      setStrokes((prev) => [...prev, p.stroke!]);
    });
    ch.on("broadcast", { event: "clear" }, ({ payload }) => {
      const p = payload as { from?: string };
      if (!fromCurrentDrawer(p?.from)) return;
      setStrokes([]);
    });
    ch.on("broadcast", { event: "undo" }, ({ payload }) => {
      const p = payload as { from?: string };
      if (!fromCurrentDrawer(p?.from)) return;
      setStrokes((prev) => prev.slice(0, -1));
    });
    ch.on("broadcast", { event: "request_state" }, ({ payload }) => {
      if (isDrawer) {
        ch.send({
          type: "broadcast",
          event: "state",
          payload: { to: (payload as { from: string }).from, from: clientId, strokes: strokesRef.current },
        });
      }
    });
    ch.on("broadcast", { event: "state" }, ({ payload }) => {
      const p = payload as { to: string; from?: string; strokes: Stroke[] };
      if (p.to !== clientId) return;
      if (!fromCurrentDrawer(p.from)) return;
      setStrokes(p.strokes ?? []);
    });

    ch.subscribe((status) => {
      if (status === "SUBSCRIBED" && !isDrawer) {
        ch.send({ type: "broadcast", event: "request_state", payload: { from: clientId } });
      }
    });
    channelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [roomId, clientId, isDrawer]);

  const addStroke = useCallback(
    (stroke: Stroke) => {
      setStrokes((prev) => [...prev, stroke]);
      channelRef.current?.send({
        type: "broadcast",
        event: "stroke",
        payload: { from: clientId, stroke },
      });
    },
    [clientId]
  );

  const clear = useCallback(() => {
    setStrokes([]);
    channelRef.current?.send({ type: "broadcast", event: "clear", payload: { from: clientId } });
  }, [clientId]);

  const undo = useCallback(() => {
    setStrokes((prev) => prev.slice(0, -1));
    channelRef.current?.send({ type: "broadcast", event: "undo", payload: { from: clientId } });
  }, [clientId]);

  const reset = useCallback(() => setStrokes([]), []);

  return { strokes, addStroke, clear, undo, reset };
}
