import { memo, useCallback, useEffect, useRef } from "react";
import { useI18n } from "../../hooks/useI18n";
import { onPress } from "../../lib/press";
import { localeTag, tr } from "../../i18n";
import { classificationLabel, displayClassification, frenchSan } from "../../lib/reviewFormat";
import type { ReviewMove } from "../../lib/types";
import ClassificationIcon from "./ClassificationIcon";

/** Variation or exploration in progress, written under the game move it starts from. */
export type VariationTrail = { label: string; sans: string[] };

/** Table of the game's moves (White / Black); the selected move stays visible, the current variation is written under its original move. */
export default function ReviewMoveList({
  moves,
  index,
  masked,
  variationTrail,
  tab,
  shownClass,
  noted,
  onSelect,
}: {
  moves: ReviewMove[];
  index: number;
  /** « Masquer les coups » mode: the list is hidden. */
  masked: boolean;
  variationTrail: VariationTrail | null;
  /** Tab open: the scroll readjusts when it changes. */
  tab: string;
  shownClass: (move: ReviewMove) => ReturnType<typeof displayClassification>;
  /** Half-moves that carry a personal note. */
  noted?: Set<number>;
  onSelect: (ply: number) => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { language } = useI18n();
  // `onSelect` changes at every render of the Review: the rows receive a stable relay that calls the latest version.
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; });
  const select = useCallback((ply: number) => onSelectRef.current(ply), []);
  // Keeps the selected move visible in the move list (internal scroll, without touching the page).
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const selected = list.querySelector<HTMLElement>(".live-move-cell.selected");
    if (!selected) {
      list.scrollTop = 0;
      return;
    }
    const top = selected.offsetTop;
    const bottom = top + selected.offsetHeight;
    const head = list.querySelector<HTMLElement>(".live-move-head")?.offsetHeight ?? 0; // sticky header: it covers the top of the list
    if (top - head < list.scrollTop) list.scrollTop = Math.max(0, top - head - 4);
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 4;
  }, [index, tab]);

  if (masked) {
    return (
      <div className="live-movelist live-movelist-masked" role="list" aria-label={tr("rv.moveList")}>
        <div className="moves-list-placeholder">{tr("rv.maskedMoves")}</div>
      </div>
    );
  }
  return (
    <div className="live-movelist" ref={listRef} role="list" aria-label={tr("rv.moveList")}>
      <div className="live-move-row live-move-head" aria-hidden="true"><span className="live-move-number">{tr("rv.colNumber")}</span><span>{tr("player.whites")}</span><span>{tr("player.blacks")}</span></div>
      {Array.from({ length: Math.ceil(moves.length / 2) }, (_, row) => {
        const white = moves[row * 2];
        const black = moves[row * 2 + 1];
        // Only the row left and the row reached change props: the others do not re-render.
        const active = index >= row * 2 + 1 && index <= row * 2 + 2;
        return (
          <MoveRow
            key={`move-row-${row}`}
            row={row}
            white={white}
            black={black}
            whiteClass={shownClass(white)}
            blackClass={black ? shownClass(black) : null}
            selectedPly={active ? index : 0}
            trail={active ? variationTrail : null}
            language={language}
            notedWhite={noted?.has(white.ply) ?? false}
            notedBlack={black ? noted?.has(black.ply) ?? false : false}
            onSelect={select}
          />
        );
      })}
    </div>
  );
}

type DisplayClass = ReturnType<typeof displayClassification>;

/** A row (white move, black move, variation in progress): memoised, it depends only on simple values. */
const MoveRow = memo(function MoveRow({ row, white, black, whiteClass, blackClass, selectedPly, trail, notedWhite, notedBlack, onSelect }: {
  row: number;
  white: ReviewMove;
  black: ReviewMove | undefined;
  whiteClass: DisplayClass;
  blackClass: DisplayClass | null;
  /** Selected move if it is on this row, 0 otherwise. */
  selectedPly: number;
  trail: VariationTrail | null;
  /** Active language: the labels are rewritten when it changes. */
  language: string;
  notedWhite: boolean;
  notedBlack: boolean;
  onSelect: (ply: number) => void;
}) {
  const cell = (move: ReviewMove, cls: DisplayClass, noted: boolean) => (
    <button type="button" key={move.ply} className={`live-move-cell ${selectedPly === move.ply ? "selected" : ""} ${selectedPly === move.ply && trail ? "in-variation" : ""}`} {...onPress(() => onSelect(move.ply), { mouseOnly: true })}>
      <span className={`classification-dot badge ${cls}`} title={classificationLabel(cls)} aria-hidden="true"><ClassificationIcon classification={cls} /></span>{frenchSan(move.san)}
      {noted && <span className="live-move-noted" title={tr("rv.notedMove")} aria-label={tr("rv.notedMove")}>✎</span>}
      {selectedPly === move.ply && <span className="live-move-label">({classificationLabel(cls).toLocaleLowerCase(localeTag())})</span>}
    </button>
  );
  return (
    <>
      <div className="live-move-row" role="listitem">
        <span className="live-move-number">{row + 1}.</span>
        {cell(white, whiteClass, notedWhite)}
        {black && blackClass ? cell(black, blackClass, notedBlack) : <span key={`move-empty-${row}-1`} />}
      </div>
      {trail && (
        <div className="live-move-variation" role="listitem" aria-label={tr("rv.fromThisMove", { label: trail.label })}>
          <span aria-hidden="true">↳</span><strong>{trail.label}</strong>
          <span className="live-variation-moves">{trail.sans.length ? `${trail.sans.length > 8 ? "… " : ""}${trail.sans.slice(-8).map(frenchSan).join(" ")}` : tr("rv.start")}</span>
        </div>
      )}
    </>
  );
});
