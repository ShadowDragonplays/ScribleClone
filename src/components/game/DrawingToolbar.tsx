import { Eraser, Trash2, Undo2 } from "lucide-react";

const COLORS = [
  "#000000","#7f8c8d","#bdc3c7","#ffffff",
  "#c0392b","#e74c3c","#e67e22","#f39c12",
  "#f1c40f","#2ecc71","#27ae60","#16a085",
  "#3498db","#2980b9","#9b59b6","#8e44ad",
  "#ec407a","#795548","#3e2723","#ff8a65",
];
const SIZES = [4, 8, 14, 22];

interface Props {
  color: string;
  size: number;
  eraser: boolean;
  onColor: (c: string) => void;
  onSize: (n: number) => void;
  onEraser: (v: boolean) => void;
  onUndo: () => void;
  onClear: () => void;
}

export function DrawingToolbar({ color, size, eraser, onColor, onSize, onEraser, onUndo, onClear }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 p-3 bg-card chunky">
      <div className="grid grid-cols-10 gap-1">
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => { onColor(c); onEraser(false); }}
            className={`w-7 h-7 rounded-md ink-border press ${color === c && !eraser ? "ring-4 ring-primary" : ""}`}
            style={{ background: c }}
            aria-label={`color ${c}`}
          />
        ))}
      </div>
      <div className="flex items-center gap-1">
        {SIZES.map((s) => (
          <button
            key={s}
            onClick={() => onSize(s)}
            className={`w-9 h-9 rounded-md ink-border bg-white press flex items-center justify-center ${size === s ? "ring-4 ring-primary" : ""}`}
            aria-label={`size ${s}`}
          >
            <span className="rounded-full bg-foreground" style={{ width: s, height: s }} />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 ml-auto">
        <button
          onClick={() => onEraser(!eraser)}
          className={`h-9 px-3 rounded-md ink-border press flex items-center gap-1 ${eraser ? "bg-secondary" : "bg-white"}`}
        >
          <Eraser size={16} /> Eraser
        </button>
        <button onClick={onUndo} className="h-9 px-3 rounded-md ink-border press bg-white flex items-center gap-1">
          <Undo2 size={16} /> Undo
        </button>
        <button onClick={onClear} className="h-9 px-3 rounded-md ink-border press bg-destructive text-destructive-foreground flex items-center gap-1">
          <Trash2 size={16} /> Clear
        </button>
      </div>
    </div>
  );
}
