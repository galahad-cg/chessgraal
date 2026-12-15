import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { useI18n } from "../hooks/useI18n";
import { onPress } from "../lib/press";
import { localeTag, tr } from "../i18n";
import { classificationLabel, frenchSan } from "../lib/reviewFormat";
import type { DisplayClass } from "../lib/types";
import ClassificationIcon from "./review/ClassificationIcon";
import ContextMenu, { type MenuPoint } from "./ContextMenu";

/** Variation or exploration in progress, written under the game move it starts from. */
export type VariationTrail = { label: string; sans: string[] };
/** `cls`: verdict shown as a badge, null when the move has not been judged. */
export type MoveCell = { ply: number; san: string; cls: DisplayClass | null; noted?: boolean };
/** `white` is null when the line starts with Black's move. */
export type MoveRowData = { number: number; white: MoveCell | null; black: MoveCell | null };

/** Table of moves (number / White / Black), shared by the Review and Position: scrolls inside its box, the selected move stays visible. */
export default function MoveTable({ rows, index, trail = null, scrollKey, onSelect, onLeave, leaveAnywhere = false }: {
  rows: MoveRowData[];
  /** Ply of the selected move. */
  index: number;
  trail?: VariationTrail | null;
  /** The scroll readjusts when it changes (tab open). */
  scrollKey?: string;
  onSelect: (ply: number) => void;
  /** Leaves the variation: offered in the menu of a right click on the variation row. */
  onLeave?: () => void;
  /** The table is itself the variation (Position): a right click anywhere on it offers the exit, not only on a variation row. */
  leaveAnywhere?: boolean;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { language } = useI18n();
  // `onSelect` changes at every render of the screen: the rows receive a stable relay that calls the latest version.
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; });
  const select = useCallback((ply: number) => onSelectRef.current(ply), []);
  const onLeaveRef = useRef(onLeave);
  useEffect(() => { onLeaveRef.current = onLeave; });
  const leave = useCallback(() => onLeaveRef.current?.(), []);
  const [menu, setMenu] = useState<MenuPoint | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const trailKey = trail ? `${trail.label} ${trail.sans.join(" ")}` : "";
  // Keeps the selected move, and the variation written under it, visible in the move list (internal scroll, without touching the page).
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const reveal = () => {
      const selected = list.querySelector<HTMLElement>(".live-move-cell.selected");
      if (!selected) {
        list.scrollTop = 0;
        return;
      }
      const top = selected.offsetTop;
      const under = list.querySelector<HTMLElement>(".live-move-variation");
      const bottom = under ? under.offsetTop + under.offsetHeight : top + selected.offsetHeight;
      const head = list.querySelector<HTMLElement>(".live-move-head")?.offsetHeight ?? 0; // sticky header: it covers the top of the list
      if (top - head < list.scrollTop) list.scrollTop = Math.max(0, top - head - 4);
      // A box too short for both: the selected move wins.
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = Math.min(bottom - list.clientHeight + 4, top - head - 4);
    };
    reveal();
    // The box also shrinks by itself (the variations under it unfold or arrive).
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [index, scrollKey, rows.length, trailKey]);

  return (
    <div className="live-movelist" ref={listRef} role="list" aria-label={tr("rv.moveList")} onContextMenu={leaveAnywhere && onLeave ? (event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); } : undefined}>
      <div className="live-move-row live-move-head" aria-hidden="true"><span className="live-move-number">{tr("rv.colNumber")}</span><span>{tr("player.whites")}</span><span>{tr("player.blacks")}</span></div>
      {rows.map((row) => {
        // Only the row left and the row reached change props: the others do not re-render.
        const active = row.white?.ply === index || row.black?.ply === index;
        return <MoveRow key={row.number} row={row} selectedPly={active ? index : 0} trail={active ? trail : null} language={language} onSelect={select} onLeave={onLeave ? leave : undefined} />;
      })}
      {menu && <LeaveVariationMenu point={menu} onClose={closeMenu} onLeave={leave} />}
    </div>
  );
}

/** One-row menu opened by a right click: leaves the variation. */
function LeaveVariationMenu({ point, onClose, onLeave }: { point: MenuPoint; onClose: () => void; onLeave: () => void }) {
  return (
    <ContextMenu point={point} label={tr("rv.leaveLine")} onClose={onClose}>
      {(close) => <button type="button" role="menuitem" className="popup-menu-item" onClick={() => { close(); onLeave(); }}><Undo2 size={18} aria-hidden="true" />{tr("rv.leaveLine")}</button>}
    </ContextMenu>
  );
}

const sameCell = (a: MoveCell | null, b: MoveCell | null) => a === b || (a !== null && b !== null && a.ply === b.ply && a.san === b.san && a.cls === b.cls && a.noted === b.noted);

type RowProps = {
  row: MoveRowData;
  /** Selected move if it is on this row, 0 otherwise. */
  selectedPly: number;
  trail: VariationTrail | null;
  /** Active language: the labels are rewritten when it changes. */
  language: string;
  onSelect: (ply: number) => void;
  onLeave?: () => void;
};

/** A row (white move, black move, variation in progress): memoised on what it shows. */
const MoveRow = memo(function MoveRow({ row, selectedPly, trail, onSelect, onLeave }: RowProps) {
  const [menu, setMenu] = useState<MenuPoint | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const cell = ({ ply, san, cls, noted }: MoveCell) => (
    <button type="button" key={ply} className={`live-move-cell ${selectedPly === ply ? "selected" : ""} ${selectedPly === ply && trail ? "in-variation" : ""}`} aria-current={selectedPly === ply ? "true" : undefined} {...onPress(() => onSelect(ply), { mouseOnly: true })}>
      {/* A move without a verdict keeps the badge's place: the moves stay aligned in their column. */}
      <span className={`classification-dot badge ${cls ?? "unjudged"}`} title={cls ? classificationLabel(cls) : undefined} aria-hidden="true">{cls && <ClassificationIcon classification={cls} />}</span>{frenchSan(san)}
      {noted && <span className="live-move-noted" title={tr("rv.notedMove")} aria-label={tr("rv.notedMove")}>✎</span>}
      {cls && selectedPly === ply && <span className="live-move-label">({classificationLabel(cls).toLocaleLowerCase(localeTag())})</span>}
    </button>
  );
  return (
    <>
      <div className="live-move-row" role="listitem">
        <span className="live-move-number">{row.number}.</span>
        {row.white ? cell(row.white) : <span className="live-move-skipped">…</span>}
        {row.black ? cell(row.black) : <span />}
      </div>
      {trail && (
        <div className="live-move-variation" role="listitem" aria-label={tr("rv.fromThisMove", { label: trail.label })} onContextMenu={onLeave ? (event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); } : undefined}>
          <span aria-hidden="true">↳</span><strong>{trail.label}</strong>
          <span className="live-variation-moves">{trail.sans.length ? `${trail.sans.length > 8 ? "… " : ""}${trail.sans.slice(-8).map(frenchSan).join(" ")}` : tr("rv.start")}</span>
        </div>
      )}
      {menu && onLeave && <LeaveVariationMenu point={menu} onClose={closeMenu} onLeave={onLeave} />}
    </>
  );
}, (a, b) => a.row.number === b.row.number && sameCell(a.row.white, b.row.white) && sameCell(a.row.black, b.row.black)
  && a.selectedPly === b.selectedPly && a.trail === b.trail && a.language === b.language && a.onSelect === b.onSelect && a.onLeave === b.onLeave);
