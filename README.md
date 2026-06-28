# Skribl — multiplayer drawing & guessing

A free real-time pictionary clone of [skribbl.io](https://skribbl.io). Create or join a room, take turns drawing a chosen word, and race to guess what everyone else is doodling.

> Live URL: _set after deployment — see Deployment below_

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19 + TanStack Start (Vite 7) + TypeScript |
| Styling | Tailwind v4, custom design tokens (`src/styles.css`) — playful skribbl-style |
| Canvas | HTML5 Canvas API + custom stroke renderer |
| Realtime | Supabase Realtime (Postgres CDC + Broadcast channels) |
| Database | Postgres (Supabase) — `rooms`, `players`, `messages` |
| Deployment | Cloudflare Workers |

> **Why not Socket.IO?** The TanStack Start template runs on Cloudflare Workers (serverless edge) which can't host a long-lived Socket.IO server. We use Supabase Realtime instead — it gives us the same primitive (WebSocket pub/sub) without operating a server.

## Architecture overview

```
                  ┌────────────────────────────────────────────────┐
                  │                  Supabase Cloud                │
                  │  Postgres tables: rooms, players, messages     │
                  │  Realtime: CDC + Broadcast channels            │
                  └───┬───────────────────────────────────────┬────┘
                      │                                       │
       postgres_changes (game state)             broadcast (drawing strokes)
                      │                                       │
            ┌─────────▼─────────┐                  ┌──────────▼──────────┐
            │  Host's browser   │                  │  Guest's browser    │
            │  (drives timers   │  <-- realtime    │  (renders canvas,   │
            │   & transitions)  │      sync -->    │   submits guesses)  │
            └───────────────────┘                  └─────────────────────┘
```

### Game state machine (driven by host)

`lobby` → `choosing` (drawer picks 1 of N words) → `drawing` → `round_end` (5s) → next drawer or `game_over`

The host client runs a 1-second tick that:
- ends the round when `now > round_ends_at`, **or**
- ends the round when every non-drawer player has guessed correctly.

After `round_end`, the host advances to the next drawer (or starts a new round, or ends the game).

### Drawing sync

- Strokes are NOT persisted in the database — they're broadcast over a Supabase **broadcast channel** (`draw:<roomId>`), which is essentially a pub/sub WebSocket topic.
- Three events: `stroke` (one polyline at a time), `clear`, `undo`.
- When a new player joins mid-round, they emit `request_state` and the drawer replays their in-memory stroke buffer to that single client (via a `state` broadcast targeted by `to: clientId`).

### Guess matching

`src/lib/words.ts` normalizes by lowercasing + trimming + collapsing whitespace. A Levenshtein distance of 1 (for words longer than 3 chars) is shown as a "close!" hint, but only an exact match awards points.

### Scoring

- Guesser: `50 + floor(timeLeft/drawTime * 200)` — faster guesses earn more.
- Drawer: `30` per correct guesser.

### Identity

No login required. The browser stores a `clientId` (UUID), `name`, and `color` in `localStorage`. The app validates room membership in code (RLS is permissive for anonymous play — see `security memory` in the project).

## File map

```
src/
├── routes/
│   ├── index.tsx          # Home: create or join a room
│   └── r.$code.tsx        # Room: lobby + game loop + overlays
├── components/game/
│   ├── DrawingCanvas.tsx  # Canvas + pointer events
│   ├── DrawingToolbar.tsx # Color picker, brush size, eraser, undo, clear
│   ├── ChatPanel.tsx      # Guess input + chat log
│   └── PlayerList.tsx     # Scoreboard with host/drawer/guessed badges
├── hooks/
│   ├── useRoom.ts         # Loads room + subscribes to postgres_changes
│   └── useDrawing.ts      # Broadcast channel for stroke sync
└── lib/
    ├── identity.ts        # clientId / name / color in localStorage
    ├── roomCode.ts        # 6-char room code generator
    └── words.ts           # Word list + guess normalization + Levenshtein
```

## Local development

```bash
bun install
bun run dev     # http://localhost:8080
```

The project uses a Supabase backend wired up via `.env`.

## Deployment

Deploy with your preferred Cloudflare workflow (Wrangler, CI/CD, or dashboard) to publish the Worker to Cloudflare's edge.

If you'd rather self-host:
- The TanStack Start build (`bun run build`) produces a Worker bundle and static assets.
- Any host that runs Workers (Cloudflare) works out of the box.
- For Render / Railway / Fly: swap the Nitro preset in `vite.config.ts` for `node-server` and deploy as a Node service.

## Roadmap (Should-haves / Nice-to-haves not in MVP)

- [ ] Hint reveals over time (`_ _ a _ _`)
- [ ] Private vs public room toggle on Home (table column exists)
- [ ] Host kick / ban
- [ ] Word categories
- [ ] Avatars
- [ ] Spectator mode

## Walkthrough talking points

- **How strokes propagate:** Drawer's `onPointerDown/Move/Up` builds a `Stroke` object → `useDrawing.addStroke` pushes it locally and sends a `broadcast` event. Other clients receive it through the channel subscription and append it to their stroke list, triggering a canvas redraw.
- **How game state is managed:** Single Postgres row per room. Host's client owns the timer and posts UPDATEs. All clients subscribe via `postgres_changes` and re-render based on `room.status`.
- **WebSocket layer:** Supabase Realtime — a hosted WebSocket gateway. CDC for durable state, broadcast for ephemeral drawing data.
- **Word matching:** Case-insensitive, whitespace-collapsed equality. Levenshtein ≤ 1 triggers "close" hint UI.
- **Cloudflare Worker constraints:** No long-lived sockets in the app server itself, hence Supabase Realtime rather than Socket.IO.
