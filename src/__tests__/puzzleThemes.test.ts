import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/puzzles.json";
import { solutionThemes } from "../lib/hints";
import { checksOnBareKing } from "../lib/hints/solution";
import { captureGain, opponentTurnFen } from "../lib/hints/question";
import { puzzleToMove } from "../lib/puzzles";
import { motifLesson, TACTIC_THEMES, type TacticThemeId } from "../lib/tacticThemes";

/** A mate, worth more than any material. */
const MATE = 100;
/** A threat to a single pawn is not what a move is played for. */
const SERIOUS = 2;

/** The most the side to move could win at once: a mate, a safe queen, or a capture (in points). */
function bestStrike(chess: Chess): number {
  return chess.moves({ verbose: true }).reduce((most, move) => {
    if (move.san.endsWith("#")) return MATE;
    if (move.promotion === "q" && !new Chess(move.after).moves({ verbose: true }).some((reply) => reply.to === move.to)) return Math.max(most, 8);
    return move.captured ? Math.max(most, captureGain(chess, move)) : most;
  }, 0);
}

/** The move answers a check without capturing, or is a quiet move after which the opponent can no longer carry out what they threatened. */
function isDefensiveMove(fen: string, uci: string): boolean {
  try {
    const before = new Chess(fen);
    const after = new Chess(fen);
    const move = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (move.captured || move.promotion) return false;
    if (before.isCheck()) return true;
    if (after.isCheck()) return false;
    return bestStrike(new Chess(opponentTurnFen(fen))) >= SERIOUS && bestStrike(after) < SERIOUS;
  } catch {
    return false;
  }
}

/** Pieces other than kings and pawns, both sides together, from which a position is no longer an endgame. */
const ENDGAME_PIECES = 4;

/**
 * Theme of a puzzle that Lichess tags “defensiveMove”. Their rule only asks that the last move be quiet: many of these puzzles
 * defend nothing. Kept when the first move really defends; otherwise the tactic the solution shows (`detected`), the endgame,
 * or null: nothing true to say of it, the puzzle is left out.
 */
function defensivePuzzleTheme(fen: string, uci: string, detected: TacticThemeId[]): TacticThemeId | null {
  const pieces = fen.split(" ")[0].replace(/[^nbrq]/gi, "").length;
  return pieces > 0 && isDefensiveMove(fen, uci) ? "defense" : trueTheme(pieces, detected);
}

/** Theme of a puzzle that Lichess tags “exposedKing”: kept when the solution opens with checks in a row, and not in a bare endgame. */
function exposedPuzzleTheme(fen: string, solution: string[], detected: TacticThemeId[]): TacticThemeId | null {
  const [board, turn] = fen.split(" ");
  const pieces = board.replace(/[^nbrq]/gi, "").length;
  const strong = pieces > 2 || board.includes(turn === "w" ? "Q" : "q");
  return strong && checksOnBareKing(fen, solution) >= 2 ? "exposed-king" : trueTheme(pieces, detected);
}

/** What can be said of a puzzle whose Lichess tag does not hold. */
function trueTheme(pieces: number, detected: TacticThemeId[]): TacticThemeId | null {
  // A mate theme would promise a mate that these solutions only threaten.
  const known = detected.filter((id) => !["mate", "back-rank", "smothered"].includes(id));
  const tactic = known.find((id) => id !== "hanging" && id !== "promotion");
  // Lichess has no overload theme: too few puzzles would carry it to make a session.
  if (tactic) return tactic === "overload" ? "deflection" : tactic;
  if (pieces <= ENDGAME_PIECES) return "endgame";
  return known[0] ?? null;
}

type Row = [string, string, string, number, TacticThemeId];

/** Position the player sees, and the solution. */
function start([, fen, moves]: Row) {
  const [setup, ...solution] = moves.split(" ");
  const chess = new Chess(fen);
  const move = chess.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] });
  return { fen: chess.fen(), solution, taken: move.captured ? move.to : null };
}

function themeOf(row: Row): TacticThemeId | null {
  const { fen, solution, taken } = start(row);
  const detected = solutionThemes(fen, solution[0], solution, taken);
  return row[4] === "defense" ? defensivePuzzleTheme(fen, solution[0], detected) : exposedPuzzleTheme(fen, solution, detected);
}

/** After `scripts/build-puzzles.mjs`: CHESSGRAAL_RELABEL=1 npx vitest run src/__tests__/puzzleThemes.test.ts */
it.runIf(process.env.CHESSGRAAL_RELABEL)("range les problèmes “defensiveMove” et “exposedKing” de Lichess sous leur vrai thème", () => {
  const rows = (data as Row[]).flatMap((row): Row[] => {
    if (row[4] !== "defense" && row[4] !== "exposed-king") return [row];
    const theme = themeOf(row);
    return theme ? [[row[0], row[1], row[2], row[3], theme]] : [];
  });
  writeFileSync("src/data/puzzles.json", JSON.stringify(rows));
});

describe("coup défensif", () => {
  it.skipIf(process.env.CHESSGRAAL_RELABEL)("chaque problème “Coup défensif” pare un échec ou une menace dès le premier coup", () => {
    const rows = (data as Row[]).filter((row) => row[4] === "defense");
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((row) => { const { fen, solution } = start(row); return !isDefensiveMove(fen, solution[0]); }).map(([id]) => id)).toEqual([]);
  });

  it("reconnaît la parade d'une menace, pas une poussée de pion en finale", () => {
    expect(isDefensiveMove("1k1r4/pp1bq3/5p2/2p5/2PQ4/6P1/PP4B1/3R2K1 w - - 0 27", "d4d5")).toBe(true);
    expect(isDefensiveMove("8/8/7p/1p2k3/1Pp4P/2P1K3/8/8 b - - 0 44", "h6h5")).toBe(false);
  });

  it("range une course de pions parmi les finales", () => {
    expect(defensivePuzzleTheme("8/p7/1p6/1r5R/1k4K1/7P/8/8 w - - 0 75", "h5b5", [])).toBe("endgame");
  });
});

it("chaque thème de la liste a de quoi remplir plusieurs séances", () => {
  const counts = new Map<string, number>();
  for (const row of data as Row[]) counts.set(row[4], (counts.get(row[4]) ?? 0) + 1);
  expect([...counts].filter(([, count]) => count < 40)).toEqual([]);
});

describe("roi exposé", () => {
  it.skipIf(process.env.CHESSGRAAL_RELABEL)("chaque problème “Roi exposé” enchaîne les échecs sur un roi sans pion pour s'abriter", () => {
    const rows = (data as Row[]).filter((row) => row[4] === "exposed-king");
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((row) => { const { fen, solution } = start(row); return checksOnBareKing(fen, solution) < 2; }).map(([id]) => id)).toEqual([]);
  });

  it("ne compte rien contre un roi abrité ou resté loin de sa rangée", () => {
    expect(checksOnBareKing("6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1", ["d1d8"])).toBe(0);
    expect(checksOnBareKing("6k1/8/8/8/8/8/8/K2R4 w - - 0 1", ["d1d8", "g8g7", "d8d7"])).toBe(2);
  });

  it("parle du roi adverse dans un problème, de ton roi dans tes fautes", () => {
    const row = (data as Row[]).find((entry) => entry[4] === "exposed-king")!;
    const move = puzzleToMove({ id: row[0], fen: row[1], moves: row[2].split(" "), rating: row[3], theme: row[4] })!;
    expect(motifLesson(move)).toContain("Le roi adverse n’a plus de pions");
    expect(TACTIC_THEMES.find(({ id }) => id === "exposed-king")!.idea).toContain("Ton roi");
  });
});
