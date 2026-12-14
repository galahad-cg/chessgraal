import { useMemo, type ReactNode } from "react";
import { Chess } from "chess.js";
import { MoveStripBar, type StepControl } from "./MoveStrip";
import MoveTable, { type MoveRowData } from "./MoveTable";
import { fenPositionKey } from "../lib/openings";
import { frenchSan } from "../lib/reviewFormat";
import { moveKey } from "../lib/positionSession";
import type { MoveClass } from "../lib/types";
import { usePositionOpening } from "../lib/useOpeningMatch";
import { useI18n } from "../hooks/useI18n";

type Entry = { san: string; number: string | null; fen: string; before: string };

/** Moves (SAN) that link two successive positions; an impossible jump (edited position) cuts the list. */
function lineEntries(fens: string[]): Entry[] {
  const entries: Entry[] = [];
  for (let i = 1; i < fens.length; i += 1) {
    try {
      const before = new Chess(fens[i - 1]);
      const target = fenPositionKey(fens[i]);
      const move = before.moves({ verbose: true }).find((candidate) => fenPositionKey(candidate.after) === target);
      if (!move) break;
      const white = before.turn() === "w";
      const full = Number(fens[i - 1].split(" ")[5]) || 1;
      entries.push({ san: move.san, number: white ? `${full}.` : i === 1 ? `${full}…` : null, fen: fens[i], before: fens[i - 1] });
    } catch {
      break;
    }
  }
  return entries;
}

/** The line's entries as rows of the move table; the numbering follows the first position (which may be Black to move). */
function tableRows(entries: Entry[], verdicts: Record<string, MoveClass>): MoveRowData[] {
  if (entries.length === 0) return [];
  const [, turn, , , , full] = entries[0].before.split(" ");
  const offset = turn === "b" ? 1 : 0;
  const rows: MoveRowData[] = [];
  entries.forEach((entry, i) => {
    const slot = i + offset;
    const row = rows[Math.floor(slot / 2)] ??= { number: (Number(full) || 1) + Math.floor(slot / 2), white: null, black: null };
    row[slot % 2 === 0 ? "white" : "black"] = { ply: i + 1, san: entry.san, cls: verdicts[moveKey(entry.before, entry.fen)] ?? null };
  });
  return rows;
}

/** The exploration's moves: the Review's table on a computer, the move strip on a phone; click to return to a move, opening name above. */
export function PositionMoveStrip({ fens, index, onJump, bar, verdicts = {}, hideOpening = false }: { fens: string[]; index: number; onJump: (index: number) => void; /** Verdicts of the moves judged so far, by `moveKey`. */ verdicts?: Record<string, MoveClass>; /** Galahad announces the opening himself: no dedicated line. */ hideOpening?: boolean; bar?: { previous: StepControl; next: StepControl; leading?: ReactNode; trailing?: ReactNode } }) {
  const { t } = useI18n();
  const entries = useMemo(() => lineEntries(fens), [fens]);
  const found = usePositionOpening(fens, index);
  const opening = hideOpening ? null : found;

  if (entries.length === 0 && !opening && !bar) return null;
  return (
    <div className="position-moves" aria-label={t("position.explorationMoves")}>
      {opening && <p className="position-opening">{opening}</p>}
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
      {!bar && entries.length > 0 && <MoveTable rows={tableRows(entries, verdicts)} index={index} onSelect={onJump} />}
    </div>
  );
}
