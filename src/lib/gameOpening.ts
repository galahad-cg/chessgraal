import { Chess } from "chess.js";
import { matchOpening, openingName, type OpeningTable } from "./openings";

/** Opening recognised in a game: ECO code and Lichess (English) name, translated at display time with `openingName`. */
export type GameOpening = { eco: string; name: string };

/** Per game, once: a list holds hundreds of rows and the table never changes during a session. */
const cache = new Map<string, GameOpening | null>();

/** Opening of a game read from its moves (the PGN header is often missing or says only “Unknown”); null if no position is known. */
export function gameOpening(id: string, pgn: string, table: OpeningTable): GameOpening | null {
  const known = cache.get(id);
  if (known !== undefined) return known;
  let found: GameOpening | null = null;
  try {
    const chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
    const match = matchOpening(chess.history({ verbose: true }).map((move) => move.after), table);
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
