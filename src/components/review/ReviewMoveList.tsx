import { tr } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { displayClassification } from "../../lib/reviewFormat";
import type { ReviewMove } from "../../lib/types";
import MoveTable, { type MoveCell, type VariationTrail } from "../MoveTable";

export type { VariationTrail };

/** The game's moves in the shared table, with their verdicts and notes; the current variation is written under its original move. */
export default function ReviewMoveList({
  moves,
  index,
  masked,
  variationTrail,
  tab,
  shownClass,
  noted,
  onSelect,
  onLeave,
}: {
  moves: ReviewMove[];
  index: number;
  /** “Masquer les coups” mode: the list is hidden. */
  masked: boolean;
  variationTrail: VariationTrail | null;
  /** Tab open: the scroll readjusts when it changes. */
  tab: string;
  shownClass: (move: ReviewMove) => ReturnType<typeof displayClassification>;
  /** Half-moves that carry a personal note. */
  noted?: Set<number>;
  onSelect: (ply: number) => void;
  /** Leaves the current variation (right click on its row). */
  onLeave?: () => void;
}) {
  useI18n(); // rewrites the placeholder when the language changes
  if (masked) {
    return (
      <div className="live-movelist live-movelist-masked" role="list" aria-label={tr("rv.moveList")}>
        <div className="moves-list-placeholder">{tr("rv.maskedMoves")}</div>
      </div>
    );
  }
  const cell = (move: ReviewMove | undefined): MoveCell | null => move ? { ply: move.ply, san: move.san, cls: shownClass(move), noted: noted?.has(move.ply) ?? false } : null;
  const rows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, row) => ({ number: row + 1, white: cell(moves[row * 2]), black: cell(moves[row * 2 + 1]) }));
  return <MoveTable rows={rows} index={index} trail={variationTrail} scrollKey={tab} onSelect={onSelect} onLeave={onLeave} />;
}
