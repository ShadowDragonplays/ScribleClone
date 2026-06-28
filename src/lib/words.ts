// Word bank for the drawing game, organized by category.
export const WORD_CATEGORIES = {
  animals: [
    "cat","dog","elephant","giraffe","penguin","octopus","kangaroo","dolphin","tiger","panda",
    "snake","rabbit","horse","cow","pig","sheep","duck","chicken","owl","frog","whale","shark",
    "butterfly","bee","spider","crab","turtle","monkey","bear","fox",
  ],
  food: [
    "pizza","hamburger","sushi","taco","ice cream","donut","cake","apple","banana","carrot",
    "popcorn","pancake","sandwich","watermelon","strawberry","cheese","egg","cookie","spaghetti",
  ],
  objects: [
    "umbrella","backpack","glasses","camera","headphones","guitar","piano","drum","laptop",
    "phone","clock","lamp","chair","table","bed","door","window","key","scissors","toothbrush",
    "hammer","wrench","ladder","candle","balloon","gift","kite","skateboard","bicycle","rocket",
  ],
  nature: [
    "mountain","beach","forest","river","volcano","castle","bridge","lighthouse","island",
    "tree","flower","sun","moon","star","cloud","rainbow","snowman","tornado",
  ],
  sports: [
    "soccer","basketball","baseball","tennis","skiing","surfing","fishing","dancing","singing","yoga",
  ],
  vehicles: [
    "car","truck","airplane","boat","train","helicopter","submarine","tractor","scooter","ambulance",
  ],
  fantasy: [
    "dragon","unicorn","ghost","robot","alien","wizard","mermaid","pirate","ninja","superhero",
    "treasure","crown","sword","shield","map","pyramid","clown","cactus","mushroom","feather",
  ],
} as const;

export type WordCategory = keyof typeof WORD_CATEGORIES | "all";
export type WordMode = "normal" | "hidden" | "combination";
export const ALL_WORD_MODES: WordMode[] = ["normal", "hidden", "combination"];

export const ALL_CATEGORIES: WordCategory[] = [
  "all", ...(Object.keys(WORD_CATEGORIES) as (keyof typeof WORD_CATEGORIES)[]),
];

export const WORDS: string[] = Object.values(WORD_CATEGORIES).flat();

function poolFor(category: WordCategory): string[] {
  if (category === "all" || !(category in WORD_CATEGORIES)) return [...WORDS];
  return [...WORD_CATEGORIES[category as keyof typeof WORD_CATEGORIES]];
}

function pickOne(pool: string[]): string | null {
  if (!pool.length) return null;
  const i = Math.floor(Math.random() * pool.length);
  return pool.splice(i, 1)[0];
}

/**
 * Pick N word options for the drawer, honoring category, custom words, and word mode.
 * - normal/hidden: single words from the pool.
 * - combination: two random words joined by a space (e.g. "ghost pizza").
 */
export function pickWordOptionsFor(
  n: number,
  category: WordCategory = "all",
  mode: WordMode = "normal",
  customWords: string[] = [],
): string[] {
  const sanitizedCustom = customWords
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 1 && w.length <= 40);
  const out: string[] = [];
  while (out.length < n) {
    const pool = [...poolFor(category), ...sanitizedCustom];
    if (mode === "combination") {
      const a = pickOne(pool);
      const b = pickOne(pool);
      if (!a || !b) break;
      out.push(`${a} ${b}`);
    } else {
      const w = pickOne(pool);
      if (!w) break;
      if (!out.includes(w)) out.push(w);
    }
  }
  return out;
}

// kept for back-compat
export function pickWordOptions(n: number, category: WordCategory = "all"): string[] {
  return pickWordOptionsFor(n, category, "normal", []);
}

export function maskWord(word: string, revealed: Set<number>): string {
  return word
    .split("")
    .map((ch, i) => {
      if (ch === " ") return "  ";
      if (revealed.has(i)) return ch;
      return "_";
    })
    .join(" ");
}

export function normalizeGuess(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

// Pick which letter indices to reveal, biased toward non-space, non-repeating positions.
export function pickRevealIndices(word: string, count: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < word.length; i++) if (word[i] !== " ") indices.push(i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const max = Math.max(0, Math.min(count, Math.floor(indices.length / 2)));
  return indices.slice(0, max).sort((a, b) => a - b);
}

// Levenshtein distance for "close" guess detection.
export function distance(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}
