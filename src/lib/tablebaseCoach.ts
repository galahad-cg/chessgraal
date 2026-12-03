import { tr, type MessageKey } from "../i18n";
import type { TablebaseOutcome, TablebaseResult } from "./tablebase";

const MAX_MOVES = 4;
/** Move played that keeps the result (nothing to say about a move that keeps a lost position). */
const KEEPS_KEY: Record<TablebaseOutcome, MessageKey | null> = { win: "tb.keepsWin", draw: "tb.keepsDraw", loss: null };
/** Move played that spoils the result: it can only go down (win → draw or loss, draw → loss). */
const SPOILS_KEY: Record<TablebaseOutcome, MessageKey | null> = { win: null, draw: "tb.spoilsToDraw", loss: "tb.spoilsToLoss" };

/**
 * What Galahad adds to his bubble when the endgame tablebases (at most 7 pieces) know the position `fen`:
 * the exact verdict (who wins, in how many moves to mate when known), the moves that keep this result
 * and, if `playedUci` is the move played from `fen`, what it gave. Empty when the tables have nothing to say. Moves stay in English notation: the bubble converts them to French (TypedText).
 */
export function tablebaseLines(result: TablebaseResult | null, fen: string, playedUci: string | null = null): string[] {
  if (!result || result.checkmate || result.stalemate) return [];
  const whiteToMove = fen.split(" ")[1] !== "b";
  const winner = result.outcome === "draw" ? null : (result.outcome === "win") === whiteToMove ? "white" : "black";
  const mate = result.outcome !== "draw" && result.mateIn !== null ? `, ${tr("tb.mateIn", { n: result.mateIn })}` : "";
  const verdict = tr(winner === null ? "tb.sayDraw" : winner === "white" ? "tb.sayWhite" : "tb.sayBlack", { mate });
  // Lost position: all moves lose, only the first (the longest defence) makes sense.
  const best = result.moves.filter((move) => move.outcome === result.outcome).slice(0, result.outcome === "loss" ? 1 : MAX_MOVES);
  const movesLine = best.length > 0
    ? `${tr(result.outcome === "loss" ? "tb.bestDefence" : result.outcome === "draw" ? "tb.drawingMoves" : "tb.winningMoves")} ${best.map((move) => move.san).join(", ")}`
    : null;
  const played = playedUci ? result.moves.find((move) => move.uci === playedUci) : undefined;
  const playedKey = played ? (played.outcome === result.outcome ? KEEPS_KEY : SPOILS_KEY)[played.outcome] : null;
  const playedLine = played && playedKey ? tr(playedKey, { move: played.san }) : null;
  return [verdict, ...(movesLine ? [movesLine] : []), ...(playedLine ? [playedLine] : [])];
}
