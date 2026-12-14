import { lineStripItems } from "../MoveStrip";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { replayLine } from "../../lib/hints";
import type { VariationTrail } from "./ReviewMoveList";
import { tr } from "../../i18n";

/**
 * What the Review shows of an open Stockfish variation or of a free exploration: ‹ › browse it,
 * “Reprise” (or Backspace) returns to the game; its line is written under the game move it starts from,
 * and on mobile it is read in the same move strip as the game.
 */
export function variationView({ candidates, exploration, previewPly, explorationReplay, mobile }: {
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  previewPly: number | null;
  explorationReplay: { moves: { san: string }[] } | null;
  mobile: boolean;
}) {
  const shownLine = candidates.selected !== null ? candidates.selectedLine : null;
  const inVariation = shownLine !== null || exploration.moves.length > 0;
  const variationTrail = ((): VariationTrail | null => {
    if (shownLine && candidates.selected !== null) {
      const played = (replayLine(candidates.fen, shownLine.pv.slice(0, candidates.ply)) ?? []).map((move) => move.san);
      // A variation of the explored position carries the exploration on.
      if (exploration.moves.length > 0) return { label: tr("rv.exploration"), sans: [...exploration.moves.map((move) => move.san), ...played] };
      return { label: tr("rv.variation", { n: candidates.selected + 1 }), sans: played };
    }
    if (exploration.moves.length > 0) {
      const sans = exploration.moves.map((move) => move.san);
      if (previewPly) sans.push(...(explorationReplay?.moves.slice(0, previewPly).map((move) => move.san) ?? []));
      return { label: tr("rv.exploration")
, sans };
    }
    return null;
  })();
  // Mobile: the open variation is read in the same move strip as the game, to browse it with the arrows while seeing its moves.
  const lineStrip = mobile && shownLine && candidates.selected !== null ? (() => {
    const parts = candidates.fen.split(" ");
    const selected = candidates.selected;
    const sans = (replayLine(candidates.fen, shownLine.pv) ?? []).map((move) => move.san);
    return lineStripItems(sans, { startNumber: Number(parts[5]) || 1, blackFirst: parts[1] === "b", view: candidates.ply, onSelect: (ply) => candidates.showLine(selected, ply) });
  })() : null;
  // Mobile: the free exploration (moves played on the board) has the same strip, with ↩ to return to the game; the strip only serves to read the moves.
  const explorationStrip = mobile && !shownLine && exploration.moves.length > 0 && variationTrail ? (() => {
    const parts = exploration.moves[0].fenBefore.split(" ");
    return lineStripItems(variationTrail.sans, { startNumber: Number(parts[5]) || 1, blackFirst: parts[1] === "b", view: variationTrail.sans.length, onSelect: () => {} });
  })() : null;
  return { shownLine, inVariation, variationTrail, lineStrip, explorationStrip };
}
