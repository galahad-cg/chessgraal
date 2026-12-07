import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Chess } from "chess.js";
import { MoveStripBar, type StepControl } from "./MoveStrip";
import { fenPositionKey } from "../lib/openings";
import { frenchSan } from "../lib/reviewFormat";
import { usePositionOpening } from "../lib/useOpeningMatch";
import { useI18n } from "../hooks/useI18n";

type Entry = { san: string; number: string | null; fen: string };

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
      entries.push({ san: move.san, number: white ? `${full}.` : i === 1 ? `${full}…` : null, fen: fens[i] });
    } catch {
      break;
    }
  }
  return entries;
}

/** List of the exploration's moves (as under the lichess / chess.com board): current move highlighted, click to return to it, opening name above. */
export function PositionMoveStrip({ fens, index, onJump, bar, hideOpening = false }: { fens: string[]; index: number; onJump: (index: number) => void; /** Galahad announces the opening himself: no dedicated line. */ hideOpening?: boolean; bar?: { previous: StepControl; next: StepControl; leading?: ReactNode; trailing?: ReactNode } }) {
  const { t } = useI18n();
  const entries = useMemo(() => lineEntries(fens), [fens]);
  const found = usePositionOpening(fens, index);
  const opening = hideOpening ? null : found;

  const current = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { current.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }, [index, entries.length]);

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
      {!bar && entries.length > 0 && (
        <ol className="position-move-list">
          {entries.map((entry, i) => (
            <li key={i}>
              {entry.number && <span className="position-move-number">{entry.number}</span>}
              <button type="button" ref={i + 1 === index ? current : undefined} className="position-move" aria-current={i + 1 === index ? "true" : undefined} data-future={i + 1 > index ? "true" : undefined} onClick={() => onJump(i + 1)}>{frenchSan(entry.san)}</button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
