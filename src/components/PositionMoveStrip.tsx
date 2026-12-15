import { useMemo, type ReactNode } from "react";
import { MoveStripBar, type StepControl } from "./MoveStrip";
import MoveTable, { type MoveRowData } from "./MoveTable";
import { lineMoves, type LineMove } from "../lib/lineMoves";
import { displayClassification, frenchSan } from "../lib/reviewFormat";
import { moveKey } from "../lib/positionSession";
import type { MoveClass } from "../lib/types";
import { usePositionOpening } from "../lib/useOpeningMatch";
import { useI18n } from "../hooks/useI18n";

/** The line's entries as rows of the move table; the numbering follows the first position (which may be Black to move). */
function tableRows(entries: LineMove[], verdicts: Record<string, MoveClass>, theoryPlies: number): MoveRowData[] {
  if (entries.length === 0) return [];
  const [, turn, , , , full] = entries[0].before.split(" ");
  const offset = turn === "b" ? 1 : 0;
  const rows: MoveRowData[] = [];
  entries.forEach((entry, i) => {
    const slot = i + offset;
    const row = rows[Math.floor(slot / 2)] ??= { number: (Number(full) || 1) + Math.floor(slot / 2), white: null, black: null };
    const verdict = verdicts[moveKey(entry.before, entry.fen)];
    row[slot % 2 === 0 ? "white" : "black"] = { ply: i + 1, san: entry.san, cls: verdict ? displayClassification({ classification: verdict }, i < theoryPlies) : null };
  });
  return rows;
}

/** The exploration's moves: the Review's table on a computer, the move strip on a phone; click to return to a move, opening name above. */
export function PositionMoveStrip({ fens, index, onJump, bar, verdicts = {}, theoryPlies = 0, hideOpening = false, onLeave }: { fens: string[]; index: number; onJump: (index: number) => void; /** Verdicts of the moves judged so far, by `moveKey`. */ verdicts?: Record<string, MoveClass>; /** Moves of the line, from its first, that are opening theory. */ theoryPlies?: number; /** Galahad announces the opening himself: no dedicated line. */ hideOpening?: boolean; /** The line is a variation: a right click on the table offers to leave it. */ onLeave?: () => void; bar?: { previous: StepControl; next: StepControl; leading?: ReactNode; trailing?: ReactNode } }) {
  const { t } = useI18n();
  const entries = useMemo(() => lineMoves(fens), [fens]);
  const found = usePositionOpening(fens, index);
  const opening = hideOpening ? null : found;

  if (entries.length === 0 && !opening && !bar) return null;
  return (
    <div className="position-moves" aria-label={t("position.explorationMoves")}>
      {/* Computer: the name's line is held even with no opening yet, so the table does not move when it appears. */}
      {(opening || (!bar && !hideOpening && entries.length > 0)) && <p className="position-opening">{opening ?? "\u00a0"}</p>}
      {/* Phone: the line is read between the previous / next arrows, as in the Review. */}
      {bar && (
        <MoveStripBar
          label={t("position.explorationMoves")}
          items={entries.map((entry, i) => ({ ply: i + 1, number: entry.number ?? undefined, label: frenchSan(entry.san), selected: i + 1 === index, onSelect: () => onJump(i + 1) }))}
          previous={bar.previous}
          next={bar.next}
          leading={bar.leading}
          trailing={bar.trailing}
        />
      )}
      {!bar && entries.length > 0 && <MoveTable rows={tableRows(entries, verdicts, theoryPlies)} index={index} onSelect={onJump} onLeave={onLeave} leaveAnywhere />}
    </div>
  );
}
