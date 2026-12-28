import type { StoredAnalysis } from "./analysisStore";
import { idbRequest } from "./kvStore";
import type { ReviewMove } from "./types";

/**
 * What Training deduces from each analysed move (themes, positional flaw) takes minutes on a phone with a large library:
 * it is kept from one launch to the next, so that only the new games are worked out.
 */
const KEY = "chessgraal-move-facts-v1";

type MoveCache = WeakMap<ReviewMove, unknown>;
/** Facts of a game: cache name → index of the move → value. `at`: date of the analysis they come from. */
type GameFacts = { at: string; facts: Record<string, Record<number, unknown>> };
type SavedFacts = { version: string; games: Record<string, GameFacts> };

const caches = new Map<string, MoveCache>();
let changed = false;
let savedAt = 0;
let loading: Promise<SavedFacts["games"]> | null = null;
const restored = new WeakSet<StoredAnalysis>();

/** Changes with the code that computes the facts (vite.config.ts); empty in development, where nothing is kept. */
const version = () => (typeof __MOVE_FACTS_VERSION__ === "undefined" ? "" : __MOVE_FACTS_VERSION__);

/** Values computed once per move (loaded analyses keep the same objects), kept from one launch to the next under `name`. */
export function moveCache<T>(name: string): { get: (move: ReviewMove) => T | undefined; set: (move: ReviewMove, value: T) => void } {
  const cache: MoveCache = new WeakMap();
  caches.set(name, cache);
  return {
    get: (move) => cache.get(move) as T | undefined,
    set: (move, value) => { cache.set(move, value); changed = true; },
  };
}

async function readSaved(): Promise<SavedFacts["games"]> {
  if (!version() || typeof indexedDB === "undefined") return {};
  try {
    const saved = await idbRequest("readonly", (store) => store.get(KEY)) as SavedFacts | undefined;
    return saved?.version === version() ? saved.games : {};
  } catch {
    return {};
  }
}

/** Gives the moves of these analyses the facts kept from an earlier launch. Never fails: what is missing is computed again. */
export async function restoreMoveFacts(analyses: StoredAnalysis[]): Promise<void> {
  loading ??= readSaved();
  const games = await loading;
  for (const analysis of analyses) {
    if (restored.has(analysis)) continue;
    restored.add(analysis);
    const saved = games[analysis.gameId];
    // Analysed again since: the scores, hence the facts, may differ.
    if (saved?.at !== analysis.createdAt) continue;
    for (const [name, values] of Object.entries(saved.facts)) {
      const cache = caches.get(name);
      for (const [index, value] of Object.entries(values)) {
        const move = analysis.review.moves[Number(index)];
        if (move) cache?.set(move, value);
      }
    }
  }
}

/** Keeps the facts of the analyses listed (all those stored: the others are dropped), at most once every `everyMs`. To call after `restoreMoveFacts`. */
export function saveMoveFacts(list: () => StoredAnalysis[], everyMs = 0): void {
  if (!changed || !version() || typeof indexedDB === "undefined" || performance.now() - savedAt < everyMs) return;
  changed = false;
  savedAt = performance.now();
  const games: SavedFacts["games"] = {};
  for (const { gameId, createdAt, review } of list()) {
    const facts: GameFacts["facts"] = {};
    for (const [name, cache] of caches) {
      review.moves.forEach((move, index) => {
        if (cache.has(move)) (facts[name] ??= {})[index] = cache.get(move);
      });
    }
    if (Object.keys(facts).length) games[gameId] = { at: createdAt, facts };
  }
  const saved: SavedFacts = { version: version(), games };
  // Write refused (quota, private mode): the facts are computed again at the next launch.
  idbRequest("readwrite", (store) => store.put(saved, KEY)).catch(() => undefined);
}

export async function clearMoveFacts(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await idbRequest("readwrite", (store) => store.delete(KEY)).catch(() => undefined);
}
