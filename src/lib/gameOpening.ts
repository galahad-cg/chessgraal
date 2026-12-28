import { Chess } from "chess.js";
import { lastOpening, MAX_THEORY_PLY, openingName, type OpeningTable } from "./openings";
import { plainMoves } from "./pgnMoves";

/** Opening recognised in a game: ECO code and Lichess (English) name, translated at display time with `openingName`. */
export type GameOpening = { eco: string; name: string };

/** Per game, once: a list holds hundreds of rows and the table never changes during a session. */
const cache = new Map<string, GameOpening | null>();

/** Positions of the first moves of a PGN. Throws if it cannot be read. */
function openingPositions(pgn: string): string[] {
  const chess = new Chess();
  const moves = /^\s*\[FEN\s/im.test(pgn) ? null : plainMoves(pgn);
  if (!moves) {
    chess.loadPgn(pgn);
    return chess.history({ verbose: true }).map((move) => move.after);
  }
  // A comment on every move: chess.js notes the position of each one while reading, four times faster than its verbose history.
  chess.loadPgn(moves.slice(0, MAX_THEORY_PLY).map((move) => `${move} {.}`).join(" "));
  return chess.getComments().map(({ fen }) => fen);
}

/**
 * Opening of a game read from its moves (the PGN header is often missing or says only “Unknown”); null if no position is known.
 * `analysed`: moves of its analysis if there is one, whose positions are already known.
 */
export function gameOpening(id: string, pgn: string, table: OpeningTable, analysed?: { fenAfter: string }[]): GameOpening | null {
  const known = cache.get(id);
  if (known !== undefined) return known;
  let found: GameOpening | null = null;
  try {
    const match = lastOpening(analysed ? analysed.map((move) => move.fenAfter) : openingPositions(pgn), table);
    if (match) found = { eco: match.eco, name: match.name };
  } catch {
    found = null;
  }
  cache.set(id, found);
  return found;
}

/** Lower-case, accent-free text. */
export function plainText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Whether a search query (any case, accents optional) matches an opening: its name in the active language, its English name or its ECO code. */
export function openingMatchesQuery(opening: GameOpening | null, query: string): boolean {
  if (!opening || !query) return false;
  const wanted = plainText(query);
  return plainText(`${opening.eco} ${openingName(opening.name)} ${opening.name}`).includes(wanted);
}

/** Blunders and mistakes made by one side in an analysis (inaccuracies are left out: too many to be worth a line in a list). */
export function sideErrors(moves: { color: "w" | "b"; classification: string }[], side: "w" | "b"): { blunders: number; mistakes: number } {
  let blunders = 0;
  let mistakes = 0;
  for (const move of moves) {
    if (move.color !== side) continue;
    if (move.classification === "blunder") blunders += 1;
    else if (move.classification === "mistake") mistakes += 1;
  }
  return { blunders, mistakes };
}
