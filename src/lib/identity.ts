// Anonymous identity stored in localStorage.
const CID_KEY = "skribl.clientId";
const NAME_KEY = "skribl.name";
const COLOR_KEY = "skribl.color";
const HOST_TOKEN_PREFIX = "skribl.hostToken.";

const PALETTE = ["#f97316","#facc15","#22c55e","#06b6d4","#3b82f6","#a855f7","#ec4899","#ef4444","#14b8a6","#eab308"];

export function getClientId(): string {
  if (typeof window === "undefined") return "ssr";
  let v = localStorage.getItem(CID_KEY);
  if (!v) {
    v = crypto.randomUUID();
    localStorage.setItem(CID_KEY, v);
  }
  return v;
}

export function getStoredName(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function setStoredName(name: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(NAME_KEY, name);
}

export function getStoredColor(): string {
  if (typeof window === "undefined") return PALETTE[0];
  let c = localStorage.getItem(COLOR_KEY);
  if (!c) {
    c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    localStorage.setItem(COLOR_KEY, c);
  }
  return c;
}

export function setStoredColor(c: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(COLOR_KEY, c);
}

// Host token (issued server-side at room creation) lets the host prove they
// own the room without relying on the publicly-visible client_id.
export function setHostToken(roomId: string, token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(HOST_TOKEN_PREFIX + roomId, token);
}
export function getHostToken(roomId: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(HOST_TOKEN_PREFIX + roomId);
}

export const COLOR_PALETTE = PALETTE;
