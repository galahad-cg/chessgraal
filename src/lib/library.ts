import { Chess } from "chess.js";
import { clearAnalyses, loadAnalyses, removeAnalyses } from "./analysisStore";
import { clearMoveFacts } from "./moveFacts";
import { readStoredJson } from "./storageSafety";
import { L } from "./hints/core";
import { plainMoves } from "./pgnMoves";

export type LibraryGame = {
  id: string;
  date: string;
  white: string;
  black: string;
  result: string;
  pgn: string;
  lastAnalysis?: string;
};

const KEY = "chessgraal-library";

/** Splits a PGN text into its valid games; pauses after each one, so that the caller may let the page respond. */
function* readPgnGames(content: string): Generator<undefined, string[]> {
  const normalized = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();

  if (!normalized) return [];

  const chunks = normalized
    .split(/(?=^\s*\[Event\s+")/gm)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const validGames: string[] = [];
  // A game already in the library is known to be valid: retrieving the same month again replays nothing.
  const known = new Set(loadLibrary().map((game) => gameKey(game.pgn)));

  for (const chunk of chunks) {
    try {
      if (!known.has(gameKey(normalizePgn(chunk)))) new Chess().loadPgn(chunk);
      validGames.push(chunk);
    } catch {
      // Ignores invalid PGN games.
    }
    yield;
  }

  return validGames;
}

export function splitPgnGames(content: string): string[] {
  const reading = readPgnGames(content);
  let step = reading.next();
  while (!step.done) step = reading.next();
  return step.value;
}

/** Longest stretch of an import before the page gets to respond. */
const SLICE_MS = 25;

/** Adds the games of a PGN text (file, or games retrieved from a site) without freezing the page, however many there are. */
export async function importPgn(content: string): Promise<LibraryGame[]> {
  const reading = readPgnGames(content);
  let sliceStart = performance.now();
  let step = reading.next();
  while (!step.done) {
    // No pause in a hidden tab: nobody waits for it, and its timers are slowed down to one per second.
    if (performance.now() - sliceStart > SLICE_MS && !document.hidden) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      sliceStart = performance.now();
    }
    step = reading.next();
  }
  return addPgnToLibrary(step.value);
}

function getHeader(
  pgn: string,
  name: string,
  fallback: string,
): string {
  // Escapes the special characters of the header's name.
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Exemple : [Date "2025.01.01"]
  const expression = new RegExp(
    "^\\s*\\[" + escapedName + '\\s+"([^"]*)"\\]',
    "m",
  );

  const match = expression.exec(pgn);
  const value = match?.[1]?.trim();

  return !value || value === "?" ? fallback : value;
}

function normalizePgn(pgn: string): string {
  return pgn.trim() + "\n";
}

/**
 * Identity of a game, independent of the PGN's formatting (extra headers, clocks, line breaks):
 * players and moves (the date is ignored). The same PGN downloaded from the site or via the API gives the same key.
 * The moves are read from the text; the game is replayed only if one is not in standard notation.
 */
function gameKey(pgn: string): string {
  const known = gameKeys.get(pgn);
  if (known !== undefined) return known;
  let key: string;
  try {
    const players = `${getHeader(pgn, "White", "")}|${getHeader(pgn, "Black", "")}`.toLowerCase();
    key = `${players}|${(plainMoves(pgn) ?? replayedMoves(pgn)).join(" ")}`;
  } catch {
    key = pgn.trim();
  }
  if (gameKeys.size >= pruneGameKeysAt) pruneGameKeys();
  gameKeys.set(pgn, key);
  return key;
}

/** Moves in standard notation, without check signs (as `plainMoves`), whatever the notation of the PGN. Throws if it is invalid. */
function replayedMoves(pgn: string): string[] {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess.history().map((move) => move.replace(/[+#]$/, ""));
}

/**
 * Drops the keys of games no longer in the library (deleted, or imports that were not kept). The library's own keys stay:
 * clearing them all made a library past the limit read every game again at each search. The next pass waits until the map has doubled.
 */
function pruneGameKeys(): void {
  const kept = new Set(libraryCache?.games.map((game) => game.pgn));
  for (const pgn of gameKeys.keys()) if (!kept.has(pgn)) gameKeys.delete(pgn);
  pruneGameKeysAt = Math.max(MIN_PRUNE_AT, gameKeys.size * 2);
}

/** Keys already computed (reading each PGN of the library at every search is costly). */
const gameKeys = new Map<string, string>();
const MIN_PRUNE_AT = 5000;
let pruneGameKeysAt = MIN_PRUNE_AT;

/** Library game matching this PGN, whatever its formatting. */
export function findLibraryGame(pgn: string): LibraryGame | undefined {
  const key = gameKey(pgn);
  return loadLibrary().find((game) => gameKey(game.pgn) === key);
}

// Last validated read: rereading and analysing all the PGNs at each addition or tab return is heavy, while the stored text rarely changes.
let libraryCache: { raw: string; games: LibraryGame[] } | null = null;

/** Copy of the list (the caller may modify it); the games themselves are shared and are not modified. */
export function loadLibrary(): LibraryGame[] {
  try {
    let raw: string | null = null;
    try { raw = localStorage.getItem(KEY); } catch { raw = null; }
    if (raw !== null && libraryCache?.raw === raw) return [...libraryCache.games];

    // null fallback: a corrupt text must not be cached as an empty library (pruneOrphanAnalyses relies on it).
    const parsed = readStoredJson(KEY, null);

    if (!Array.isArray(parsed)) return [];

    const games = parsed.filter(
      (item): item is LibraryGame =>
        !!item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.pgn === "string",
    );
    if (raw !== null) libraryCache = { raw, games };
    return [...games];
  } catch {
    return [];
  }
}

/**
 * Removes the analyses whose game is no longer in the library. They survive when only the localStorage is emptied
 * (the analyses are in IndexedDB) and would then offer usernames from vanished games. No effect if the stored list is unreadable.
 */
export function pruneOrphanAnalyses(): void {
  try {
    const games = loadLibrary();
    // loadLibrary caches only a stored list it could read: anything else means unreadable.
    const raw = localStorage.getItem(KEY);
    if (raw !== null && libraryCache?.raw !== raw) return;
    const ids = new Set(games.map((game) => game.id));
    const orphans = loadAnalyses().filter((analysis) => !ids.has(analysis.gameId)).map((analysis) => analysis.gameId);
    if (orphans.length > 0) removeAnalyses(orphans);
  } catch {
    /* read impossible: we delete nothing */
  }
}

export function saveLibrary(items: LibraryGame[]): void {
  const raw = JSON.stringify(items);
  localStorage.setItem(KEY, raw);
  // The next loadLibrary (App reloads after every change) then skips the full re-parse.
  // Copies: the callers keep the objects they passed (and the added games returned to them).
  libraryCache = { raw, games: items.map((game) => ({ ...game })) };
}

/** Settings, display choices and facts about this device. Every other `chessgraal-…` key holds the user's data, so a new one is erased without being listed anywhere. */
const KEPT_ON_RESET = [
  "chessgraal-review-settings-v1",
  "chessgraal-analysis-depth-v1",
  "chessgraal-language-v1",
  "chessgraal-position-galahad-v1",
  "chessgraal-opening-vary-v1",
  "chessgraal-variants-open-v1",
  "chessgraal-training-tab",
  "chessgraal-persist-asked-v1",
  "chessgraal-analysis-speed-v1",
];

/** Erases everything but the settings. Resolves once the analyses (IndexedDB) are gone too. */
export async function clearAllData(): Promise<void> {
  const gone = Promise.all([clearAnalyses(), clearMoveFacts()]);
  for (const key of Object.keys(localStorage)) {
    // The phone voice is one key per language.
    if (key.startsWith("chessgraal-") && !/^chessgraal-native-voice-/.test(key) && !KEPT_ON_RESET.includes(key)) localStorage.removeItem(key);
  }
  await gone;
}

/** `content`: PGN text, or games already split by `splitPgnGames`. */
export function addPgnToLibrary(content: string | string[]): LibraryGame[] {
  const chunks = typeof content === "string" ? splitPgnGames(content) : content;

  if (chunks.length === 0) {
    throw new Error(L("Aucune partie PGN valide trouvée. Vérifie le contenu collé.", "No valid PGN game found. Check the pasted content."));
  }

  const games = loadLibrary();
  const added: LibraryGame[] = [];
  const knownKeys = new Set(games.map((game) => gameKey(game.pgn)));

  for (const chunk of chunks) {
    const normalizedPgn = normalizePgn(chunk);

    const key = gameKey(normalizedPgn);
    if (knownKeys.has(key)) continue;
    knownKeys.add(key);

    const game: LibraryGame = {
      id: crypto.randomUUID(),
      date: getHeader(chunk, "Date", ""),
      white: getHeader(chunk, "White", L("Blancs", "White")),
      black: getHeader(chunk, "Black", L("Noirs", "Black")),
      result: getHeader(chunk, "Result", "*"),
      pgn: normalizedPgn,
    };

    games.unshift(game);
    added.push(game);
  }

  if (added.length > 0) {
    saveLibrary(games);
  }

  return added;
}

/**
 * Removes duplicate games (same key: players and moves). Preferably keeps the one that already has an analysis,
 * otherwise the oldest. Returns the number of games removed.
 */
export function removeLibraryDuplicates(hasAnalysis: (gameId: string) => boolean): number {
  const games = loadLibrary();
  const groups = new Map<string, LibraryGame[]>();
  for (const game of games) {
    const key = gameKey(game.pgn);
    groups.set(key, [...(groups.get(key) ?? []), game]);
  }
  const removed = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    // The library is sorted from most recent to oldest: the last of the group is the oldest.
    const keeper = group.find((game) => hasAnalysis(game.id)) ?? group[group.length - 1];
    for (const game of group) if (game.id !== keeper.id) removed.add(game.id);
  }
  if (removed.size > 0) saveLibrary(games.filter((game) => !removed.has(game.id)));
  return removed.size;
}

/** Puts back removed games (undoing a deletion); ignores those already present. */
export function restoreLibraryGames(games: LibraryGame[]): void {
  const current = loadLibrary();
  const present = new Set(current.map((game) => game.id));
  const back = games.filter((game) => !present.has(game.id));
  if (back.length > 0) saveLibrary([...back, ...current]);
}

/** Removes the chosen games from the library. Returns the number of games removed. */
export function removeLibraryGames(ids: string[]): number {
  const drop = new Set(ids);
  const games = loadLibrary();
  const kept = games.filter((game) => !drop.has(game.id));
  if (kept.length !== games.length) saveLibrary(kept);
  return games.length - kept.length;
}

