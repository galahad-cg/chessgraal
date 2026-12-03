import type { EngineEval } from "./types";

const KEY = "chessgraal-engine-evaluation-cache-v2";
const MAX_ENTRIES = 350;
// v2: the v1 entries contained `score mate 0` converted to 0 cp (checkmate position misinterpreted).
const ENGINE_VERSION = "stockfish-local-v2";

type CacheEntry = { key: string; value: EngineEval; savedAt: number };

// The depth is part of the value, not of the position's identity:
// a deeper result can satisfy a shallower request.
function cacheKey(fen: string): string {
  return `${ENGINE_VERSION}|${fen}`;
}

function isEngineEval(value: unknown): value is EngineEval {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<EngineEval>;
  return Number.isFinite(candidate.scoreCp) &&
    Number.isFinite(candidate.depth) && candidate.depth! >= 0 &&
    (candidate.mate === null || candidate.mate === undefined || Number.isFinite(candidate.mate)) &&
    Array.isArray(candidate.pv) && candidate.pv.every((move) => typeof move === "string");
}

/** Last decoded read: the JSON is only reparsed if the stored text has changed (one read per analysed move). */
let parsed: { raw: string; entries: CacheEntry[] } | null = null;

function readEntries(): CacheEntry[] {
  try {
    const raw = localStorage.getItem(KEY) ?? "[]";
    if (parsed?.raw === raw) return parsed.entries;
    const entries = parseEntries(raw);
    parsed = { raw, entries };
    return entries;
  } catch {
    return [];
  }
}

function parseEntries(raw: string): CacheEntry[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is CacheEntry => {
      if (!entry || typeof entry !== "object") return false;
      const candidate = entry as Partial<CacheEntry>;
      return typeof candidate.key === "string" &&
        typeof candidate.savedAt === "number" && isEngineEval(candidate.value);
    });
  } catch {
    return [];
  }
}

export function getCachedEvaluation(fen: string, depth: number): EngineEval | undefined {
  const key = cacheKey(fen);
  const entry = readEntries().find((item) => item.key === key);
  // Never satisfy a request with a shallower analysis.
  return entry && entry.value.depth >= depth ? entry.value : undefined;
}

export function cacheEvaluation(fen: string, _requestedDepth: number, value: EngineEval): void {
  cacheEvaluations([[fen, value]]);
}

/** Several evaluations in a single write: a game analysis no longer saves the cache at each position. */
export function cacheEvaluations(items: ReadonlyArray<readonly [fen: string, value: EngineEval]>): void {
  try {
    let next = readEntries();
    let changed = false;
    const savedAt = Date.now();
    for (const [fen, value] of items) {
      if (!isEngineEval(value)) continue;
      const key = cacheKey(fen);
      const previous = next.find((entry) => entry.key === key);
      // A shallower result must not overwrite a better-quality analysis.
      if (previous && previous.value.depth > value.depth) continue;
      next = [{ key, value, savedAt }, ...next.filter((entry) => entry.key !== key)];
      changed = true;
    }
    if (!changed) return;
    const kept = next.slice(0, MAX_ENTRIES);
    const raw = JSON.stringify(kept);
    localStorage.setItem(KEY, raw);
    parsed = { raw, entries: kept };
  } catch {
    // The cache is an optimisation: quota or unavailable storage does not block the analysis.
  }
}

export function clearEvaluationCache(): void {
  try { localStorage.removeItem(KEY); } catch { /* stockage indisponible */ }
}
