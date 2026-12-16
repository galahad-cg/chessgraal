import { moveExpectedLoss, sideAccuracy } from "./accuracy";
import { classifyMove, keptMateClassification } from "./exploration";
import type { ReviewMove, ReviewResult } from "./types";
import { L } from "./hints/core";

const KEY = "chessgraal-analyses";

export type StoredAnalysis = {
  gameId: string;
  createdAt: string;
  review: ReviewResult;
};

function isValidReview(value: unknown): value is ReviewResult {
  if (!value || typeof value !== "object") return false;

  const review = value as Partial<ReviewResult>;

  return (
    !!review.game &&
    typeof review.game === "object" &&
    Array.isArray(review.game.moves) &&
    review.game.moves.length > 0 &&
    Array.isArray(review.game.positions) &&
    review.game.positions.length >= review.game.moves.length + 1 &&
    Array.isArray(review.moves) &&
    review.moves.length === review.game.moves.length &&
    Array.isArray(review.evaluationsWhitePov) &&
    typeof review.whiteAccuracy === "number" &&
    typeof review.blackAccuracy === "number"
  );
}

/*
 * Analyses (several MB) are stored in IndexedDB, far less limited than localStorage (~5 MB).
 * The API stays synchronous: `initAnalysisStore()` loads the value into memory at startup, writes are propagated.
 * Without IndexedDB (or on failure), we fall back to localStorage as before.
 */
const DB_NAME = "chessgraal";
const STORE = "kv";
let idbReady = false;
let memoryRaw: string | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbRequest(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const db = await openDb();
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}


/** To call once before the first render: loads the analyses into memory and migrates the old localStorage storage. */
export async function initAnalysisStore(): Promise<void> {
  if (idbReady || typeof indexedDB === "undefined") return;
  try {
    const stored = await idbRequest("readonly", (store) => store.get(KEY));
    const legacy = readLocal();
    // A localStorage copy exists: old data to migrate, or fallback after an IndexedDB write failure (the most recent).
    if (legacy !== null) {
      await idbRequest("readwrite", (store) => store.put(legacy, KEY));
      removeLocal();
    }
    memoryRaw = legacy ?? (typeof stored === "string" ? stored : null);
    idbReady = true;
  } catch {
    idbReady = false;
  }
}

function readLocal(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function removeLocal(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No effect.
  }
}

function readRaw(): string | null {
  return idbReady ? memoryRaw : readLocal();
}

async function writeRaw(raw: string | null): Promise<void> {
  if (!idbReady) {
    if (raw === null) removeLocal();
    else localStorage.setItem(KEY, raw);
    return;
  }
  memoryRaw = raw;
  try {
    await idbRequest("readwrite", (store) => (raw === null ? store.delete(KEY) : store.put(raw, KEY)));
  } catch (error) {
    // Write refused (quota, private mode): backup copy in localStorage, picked up at the next startup.
    if (raw !== null) localStorage.setItem(KEY, raw);
    else throw error;
  }
}

/** Raw content (JSON) of the analyses, for the backup. */
export function exportRawAnalyses(): string | null {
  return readRaw();
}

/** Replaces all the analyses with already validated raw content (restore). */
export function importRawAnalyses(raw: string): Promise<void> {
  return writeRaw(raw);
}

// Last validated reading: the entry may weigh several MB and the library queries it at each render.
let parsedCache: { raw: string; analyses: StoredAnalysis[] } | null = null;

/** Shared list (not to be modified): avoids a copy at each search. */
function cachedAnalyses(): readonly StoredAnalysis[] {
  try {
    const raw = readRaw() ?? "[]";
    if (parsedCache?.raw !== raw) parsedCache = { raw, analyses: parseAnalyses(raw) };
    return parsedCache.analyses;
  } catch {
    return [];
  }
}

export function loadAnalyses(): StoredAnalysis[] {
  return [...cachedAnalyses()];
}

/**
 * Analyses saved before keeping a forced mate stopped being penalised: the verdict and the loss of these moves are recomputed on reading
 * from the stored scores, without rerunning Stockfish or rewriting the storage.
 */
export function withKeptMatesReclassified(move: ReviewMove): ReviewMove {
  if (move.evalBeforeMate == null || move.evalAfterMate === undefined) return move;
  const after = { scoreCp: -move.evalAfterForMover, mate: move.evalAfterMate };
  const classification = keptMateClassification({ mate: move.evalBeforeMate }, after, move.bestUci === move.uci);
  if (!classification || (classification === move.classification && move.cpLoss === 0)) return move;
  // “Manqué” applies only to inaccuracies and mistakes.
  const next: ReviewMove = { ...move, classification, cpLoss: 0 };
  delete next.missed;
  return next;
}

/** Analyses saved when a centipawn loss was enough to make an inaccuracy: these moves are reread on the expected-score loss alone. */
export function withExpectedLossClass(move: ReviewMove): ReviewMove {
  if (move.classification !== "inaccuracy" && move.classification !== "good") return move;
  if (move.evalBeforeMate != null || move.evalAfterMate != null) return move;
  const classification = classifyMove(moveExpectedLoss(move), move.bestUci === move.uci);
  if (classification === move.classification) return move;
  const next: ReviewMove = { ...move, classification };
  if (classification !== "inaccuracy") delete next.missed;
  return next;
}

function migrateReview(review: ReviewResult): ReviewResult {
  const moves = review.moves.map((move) => withExpectedLossClass(withKeptMatesReclassified(move)));
  // The saved accuracy may come from an old formula: it is recomputed from the moves.
  return {
    ...review,
    moves,
    whiteAccuracy: sideAccuracy(moves, "w") ?? review.whiteAccuracy,
    blackAccuracy: sideAccuracy(moves, "b") ?? review.blackAccuracy,
  };
}

function parseAnalyses(raw: string): StoredAnalysis[] {
  try {
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item): item is StoredAnalysis => {
      if (!item || typeof item !== "object") return false;

      const entry = item as Partial<StoredAnalysis>;

      return (
        typeof entry.gameId === "string" &&
        entry.gameId.length > 0 &&
        typeof entry.createdAt === "string" &&
        isValidReview(entry.review)
      );
    }).map((entry) => ({ ...entry, review: migrateReview(entry.review) }));
  } catch {
    return [];
  }
}

/**
 * JSON of each cached analysis, computed once: a save now serialises only the new analysis (a series
 * of analyses otherwise reserialised the whole library at each game). Cache objects are never modified, and
 * the `[a,b,…]` assembled this way is exactly what JSON.stringify of the list would give.
 */
const entryJson = new WeakMap<StoredAnalysis, string>();

function toJson(entry: StoredAnalysis): string {
  let json = entryJson.get(entry);
  if (json === undefined) {
    json = JSON.stringify(entry);
    entryJson.set(entry, json);
  }
  return json;
}

const joinJson = (items: string[]) => `[${items.join(",")}]`;

export function getAnalysis(
  gameId: string,
): StoredAnalysis | undefined {
  return cachedAnalyses().find(
    (analysis) => analysis.gameId === gameId,
  );
}

export function hasValidAnalysis(gameId: string): boolean {
  return getAnalysis(gameId) !== undefined;
}

export function saveAnalysis(entry: StoredAnalysis): void {
  if (!isValidReview(entry.review)) {
    throw new Error(
      L("Impossible de sauvegarder une analyse incomplète.", "Cannot save an incomplete analysis."),
    );
  }

  const others = cachedAnalyses().filter(
    (analysis) => analysis.gameId !== entry.gameId,
  );

  // The IndexedDB write goes in the background: memory is up to date right away.
  const raw = joinJson([JSON.stringify(entry), ...others.map(toJson)]);
  // The cache follows the write: otherwise the next read would reread and revalidate all the analyses (several MB).
  // The others come from the cache (already migrated); the new one is too, as on rereading. If the write fails, the text read no longer
  // matches the cache key and everything is reread.
  parsedCache = { raw, analyses: [{ ...entry, review: migrateReview(entry.review) }, ...others] };
  writeRaw(raw).catch(() => undefined);
}

/** Deletes the analyses of the games removed from the library. */
export function removeAnalyses(gameIds: string[]): void {
  const drop = new Set(gameIds);
  const all = loadAnalyses();
  const kept = all.filter((analysis) => !drop.has(analysis.gameId));
  if (kept.length === all.length) return;
  const raw = joinJson(kept.map(toJson));
  parsedCache = { raw, analyses: kept };
  writeRaw(raw).catch(() => undefined);
}

export function clearAnalyses(): Promise<void> {
  return writeRaw(null).catch(() => undefined);
}
