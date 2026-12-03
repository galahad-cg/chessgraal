/**
 * Endgame tablebases (Syzygy, and distance to mate when known) via Lichess's public service, without an account:
 * exact result of a position of at most 7 pieces, and of each legal move. Answers kept for the session;
 * offline or on error, nothing is displayed (the Stockfish analysis remains).
 */

export const TABLEBASE_URL = "https://tablebase.lichess.ovh/standard";
export const TABLEBASE_MAX_PIECES = 7;

/** Result from one side's point of view; a win too long for the 50-move rule counts as a draw. */
export type TablebaseOutcome = "win" | "draw" | "loss";
export type TablebaseMove = {
  uci: string;
  san: string;
  /** Result for the side that plays this move. */
  outcome: TablebaseOutcome;
  /** Moves (not plies) to mate when the tables give it, otherwise null. */
  mateIn: number | null;
};
export type TablebaseResult = {
  /** Result for the side to move. */
  outcome: TablebaseOutcome;
  mateIn: number | null;
  checkmate: boolean;
  stalemate: boolean;
  /** From best to worst, as the tables rank them. */
  moves: TablebaseMove[];
};

type RawEntry = { category?: string; dtm?: number | null; checkmate?: boolean; stalemate?: boolean };
type RawMove = RawEntry & { uci?: string; san?: string };
type RawResult = RawEntry & { moves?: RawMove[] };

const OUTCOMES: Record<string, TablebaseOutcome> = {
  win: "win", "syzygy-win": "win", "maybe-win": "win",
  draw: "draw", "cursed-win": "draw", "blessed-loss": "draw",
  loss: "loss", "syzygy-loss": "loss", "maybe-loss": "loss",
};
const INVERSE: Record<TablebaseOutcome, TablebaseOutcome> = { win: "loss", draw: "draw", loss: "win" };

const mateIn = (dtm: number | null | undefined) => (typeof dtm === "number" && dtm !== 0 ? Math.ceil(Math.abs(dtm) / 2) : null);

/** Is the position covered by the tables (at most 7 pieces, no castling rights)? */
export function inTablebase(fen: string): boolean {
  const [board, , castling] = fen.split(" ");
  if (!board || (castling && castling !== "-")) return false;
  return (board.match(/[a-z]/gi)?.length ?? 99) <= TABLEBASE_MAX_PIECES;
}

/** Raw Lichess answer → result; null if the tables do not know. */
export function parseTablebase(raw: RawResult): TablebaseResult | null {
  const outcome = OUTCOMES[raw.category ?? ""];
  if (!outcome) return null;
  const moves: TablebaseMove[] = [];
  for (const move of raw.moves ?? []) {
    const after = OUTCOMES[move.category ?? ""];
    if (!after || !move.uci) continue;
    // A move's result is given for the opponent, who has the move after it; the mate counts this move in addition.
    const outcome = move.checkmate ? "win" : INVERSE[after];
    const dtm = move.checkmate ? 0 : move.dtm;
    moves.push({ uci: move.uci, san: move.san ?? move.uci, outcome, mateIn: outcome === "win" && typeof dtm === "number" ? Math.ceil((Math.abs(dtm) + 1) / 2) : null });
  }
  return { outcome, mateIn: mateIn(raw.dtm), checkmate: !!raw.checkmate, stalemate: !!raw.stalemate, moves };
}

const cache = new Map<string, Promise<TablebaseResult | null>>();
const CACHE_SIZE = 200;

/** Queries the tables (a single request per position and per session); null outside the tables, rejection on a network error. */
export function fetchTablebase(fen: string, fetcher: typeof fetch = fetch): Promise<TablebaseResult | null> {
  if (!inTablebase(fen)) return Promise.resolve(null);
  const key = fen.split(" ").slice(0, 4).join(" ");
  const cached = cache.get(key);
  if (cached) return cached;
  const request = fetcher(`${TABLEBASE_URL}?fen=${encodeURIComponent(key)}`)
    .then((response) => {
      if (!response.ok) throw new Error(`tablebase ${response.status}`);
      return response.json() as Promise<RawResult>;
    })
    .then(parseTablebase);
  // An error (offline, request limit) is not kept: the position will be requested again later.
  request.catch(() => cache.delete(key));
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
  cache.set(key, request);
  return request;
}

/** Empties the cache (tests). */
export function clearTablebaseCache(): void {
  cache.clear();
}
