import { useEffect, useRef, useState } from "react";
import type { Message, Player } from "@/hooks/useRoom";
import { Send } from "lucide-react";

interface Props {
  messages: Message[];
  players: Player[];
  myClientId: string;
  drawerClientId: string | null;
  hasGuessed: boolean;
  onSend: (text: string) => void;
}

export function ChatPanel({ messages, myClientId, drawerClientId, hasGuessed, onSend }: Props) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const isDrawer = myClientId === drawerClientId;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const disabled = isDrawer || hasGuessed;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = text.trim().slice(0, 200);
    if (!v) return;
    onSend(v);
    setText("");
  }

  return (
    <div className="flex flex-col h-full bg-card chunky overflow-hidden">
      <div className="px-3 py-2 border-b-2 border-border bg-secondary font-display font-semibold">
        Chat &amp; Guesses
      </div>
      <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-1 text-sm">
        {messages.map((m) => {
          const base = "px-2 py-1 rounded-md";
          if (m.kind === "correct")
            return (
              <div key={m.id} className={`${base} bg-success/20 text-success-foreground/90 font-medium`}>
                ✅ <span style={{ color: m.player_color ?? undefined }}>{m.player_name}</span> guessed the word!
              </div>
            );
          if (m.kind === "close")
            return (
              <div key={m.id} className={`${base} bg-warn/30 text-warn-foreground`}>
                <span className="font-semibold">{m.player_name}:</span> {m.text} <span className="opacity-60">(close!)</span>
              </div>
            );
          if (m.kind === "system")
            return (
              <div key={m.id} className={`${base} text-muted-foreground italic text-center`}>
                {m.text}
              </div>
            );
          return (
            <div key={m.id} className={base}>
              <span className="font-semibold" style={{ color: m.player_color ?? undefined }}>
                {m.player_name}:
              </span>{" "}
              {m.text}
            </div>
          );
        })}
      </div>
      <form onSubmit={submit} className="flex border-t-2 border-border">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          maxLength={200}
          placeholder={isDrawer ? "You're drawing!" : hasGuessed ? "You guessed it!" : "Type your guess…"}
          className="flex-1 px-3 py-2 bg-white outline-none disabled:bg-muted disabled:text-muted-foreground"
        />
        <button
          type="submit"
          disabled={disabled}
          className="px-4 bg-primary text-primary-foreground border-l-2 border-border disabled:opacity-50"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
