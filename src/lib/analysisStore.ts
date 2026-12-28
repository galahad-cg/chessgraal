import { moveExpectedLoss, sideAccuracy } from "./accuracy";
import { classifyMove, keptMateClassification } from "./exploration";
import { idbRequest } from "./kvStore";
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
 * Analyses (several MB) are stored in IndexedDB, far less limited than localStorage (~5 MB), one record per game: saving a game
 * writes that game alone. The API stays synchronous: `initAnalysisStore()` loads them into memory at startup, writes are propagated.
 * Without IndexedDB, they are one JSON list in localStorage, under KEY.
 */
const RECORD = `${KEY}/`;
/** Every record: “0” is the character after “/”. */
const allRecords = () => IDBKeyRange.bound(RECORD, `${KEY}0`, false, true);
/** The analyses, last saved first; null: localStorage is used. */
let memory: StoredAnalysis[] | null = null;

/** To call once before the first render: loads the analyses into memory and moves in those kept elsewhere. */
export async function initAnalysisStore(): Promise<void> {
  if (memory || typeof indexedDB === "undefined") return;
  try {
    const records = await idbRequest("readonly", (store) => store.getAll(allRecords())) as string[];
    // Older versions kept the whole list under KEY; localStorage holds older data still, or the records IndexedDB refused.
    const list = await idbRequest("readonly", (store) => store.get(KEY));
    const local = readLocal();
    const byGame = new Map(records.flatMap((raw) => parseAnalyses(`[${raw}]`)).map((entry) => [entry.gameId, entry]));
    const moved = new Map<string, StoredAnalysis>();
    for (const entry of [list, local].flatMap((raw) => (typeof raw === "string" ? parseAnalyses(raw) : []))) {
      if ((byGame.get(entry.gameId)?.createdAt ?? "") > entry.createdAt) continue;
      byGame.set(entry.gameId, entry);
      moved.set(entry.gameId, entry);
    }
    memory = [...byGame.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
    if (list === undefined && local === null) return;
    // One transaction: if it fails, the list stays where it is for the next startup.
    await putRecords([...moved.values()], (store) => store.delete(KEY));
    removeLocal();
  } catch {
    // Unreadable: localStorage. Read but not moved: memory is complete.
  }
}

/** Writes these analyses in one transaction, after what `before` erases. */
function putRecords(entries: StoredAnalysis[], before: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return idbRequest("readwrite", (store) => {
    let request = before(store);
    for (const entry of entries) request = store.put(toJson(entry), RECORD + entry.gameId);
    return request;
  });
}

/** IndexedDB refused the write (quota, private mode): backup copy in localStorage, picked up at the next startup. */
function keepInLocal(entry: StoredAnalysis): void {
  const others = parseAnalyses(readLocal() ?? "[]").filter((other) => other.gameId !== entry.gameId);
  localStorage.setItem(KEY, joinJson([entry, ...others].map(toJson)));
}

function readLocal(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function writeLocal(raw: string): void {
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Quota: the text read no longer matches the cache key and everything is reread.
  }
}

function removeLocal(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No effect.
  }
}

/** Raw content (JSON) of the analyses, for the backup. */
export function exportRawAnalyses(): string | null {
  return memory ? joinJson(memory.map(toJson)) : readLocal();
}

/** Replaces all the analyses with already validated raw content (restore). If the write is refused, the previous ones stay. */
export async function importRawAnalyses(raw: string): Promise<void> {
  if (!memory) {
    localStorage.setItem(KEY, raw);
    return;
  }
  const analyses = [...new Map(parseAnalyses(raw).reverse().map((entry) => [entry.gameId, entry])).values()].reverse();
  await putRecords(analyses, (store) => { store.delete(KEY); return store.delete(allRecords()); });
  removeLocal();
  memory = analyses;
}

// Last validated reading of localStorage: the entry may weigh several MB and the library queries it at each render.
let parsedCache: { raw: string; analyses: StoredAnalysis[] } | null = null;

/** Shared list (not to be modified): avoids a copy at each search. */
function cachedAnalyses(): readonly StoredAnalysis[] {
  if (memory) return memory;
  try {
    const raw = readLocal() ?? "[]";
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
 * JSON of each cached analysis, computed once: in localStorage, a save serialises only the new analysis (a series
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

  // As on rereading.
  const saved = { ...entry, review: migrateReview(entry.review) };
  if (memory) {
    memory = [saved, ...others];
    // The write goes in the background: memory is up to date right away.
    idbRequest("readwrite", (store) => store.put(JSON.stringify(entry), RECORD + entry.gameId)).catch(() => keepInLocal(entry)).catch(() => undefined);
    return;
  }
  const raw = joinJson([JSON.stringify(entry), ...others.map(toJson)]);
  // The cache follows the write: otherwise the next read would reread and revalidate all the analyses (several MB).
  parsedCache = { raw, analyses: [saved, ...others] };
  writeLocal(raw);
}

/** Deletes the analyses of the games removed from the library. */
export function removeAnalyses(gameIds: string[]): void {
  const drop = new Set(gameIds);
  const all = loadAnalyses();
  const kept = all.filter((analysis) => !drop.has(analysis.gameId));
  if (kept.length === all.length) return;
  if (memory) {
    memory = kept;
    // A refused deletion leaves an analysis without a game, removed at the next startup (`pruneOrphanAnalyses`).
    idbRequest("readwrite", (store) => gameIds.map((id) => store.delete(RECORD + id))[gameIds.length - 1]).catch(() => undefined);
    return;
  }
  const raw = joinJson(kept.map(toJson));
  parsedCache = { raw, analyses: kept };
  writeLocal(raw);
}

export async function clearAnalyses(): Promise<void> {
  removeLocal();
  if (!memory) return;
  memory = [];
  await idbRequest("readwrite", (store) => { store.delete(KEY); return store.delete(allRecords()); }).catch(() => undefined);
}
