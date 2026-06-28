import { useEffect, useRef } from "react";
import type { Stroke } from "@/hooks/useDrawing";

interface CanvasProps {
  strokes: Stroke[];
  canDraw: boolean;
  color: string;
  size: number;
  eraser: boolean;
  onStroke: (s: Stroke) => void;
}

const CANVAS_W = 800;
const CANVAS_H = 600;

export function DrawingCanvas({ strokes, canDraw, color, size, eraser, onStroke }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<Stroke | null>(null);

  // Redraw whenever strokes change
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    for (const s of strokes) renderStroke(ctx, s);
    if (drawingRef.current) renderStroke(ctx, drawingRef.current);
  }, [strokes]);

  function renderStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
    if (s.points.length === 0) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = s.eraser ? "#ffffff" : s.color;
    ctx.lineWidth = s.size;
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    if (s.points.length === 1) {
      ctx.lineTo(s.points[0].x + 0.1, s.points[0].y + 0.1);
    } else {
      for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
    }
    ctx.stroke();
  }

  function getPos(e: React.PointerEvent) {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  function onDown(e: React.PointerEvent) {
    if (!canDraw) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = getPos(e);
    drawingRef.current = {
      id: crypto.randomUUID(),
      color,
      size,
      eraser,
      points: [p],
    };
    redrawLive();
  }

  function onMove(e: React.PointerEvent) {
    if (!canDraw || !drawingRef.current) return;
    drawingRef.current.points.push(getPos(e));
    redrawLive();
  }

  function onUp() {
    if (!drawingRef.current) return;
    const s = drawingRef.current;
    drawingRef.current = null;
    onStroke(s);
  }

  function redrawLive() {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    for (const s of strokes) renderStroke(ctx, s);
    if (drawingRef.current) renderStroke(ctx, drawingRef.current);
  }

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
      className="w-full h-auto bg-white chunky touch-none"
      style={{ aspectRatio: `${CANVAS_W}/${CANVAS_H}`, cursor: canDraw ? "crosshair" : "not-allowed" }}
    />
  );
}
