import { useMemo, type ReactNode } from "react";
import { getActiveLanguage, tr } from "../../i18n";
import { openingName } from "../../lib/openings";
import { useOpeningMatch } from "../../lib/useOpeningMatch";
import type { DisplayClass, ReviewMove } from "../../lib/types";
import { accuracyFromExpectedLosses, moveExpectedLoss } from "../../lib/accuracy";
import CountUp from "../CountUp";
import { classificationLabel, displayClassification, frenchSan } from "../../lib/reviewFormat";
import { PHASE_LABELS, PHASE_ORDER, phasesForMoves, type GamePhase } from "../../lib/phases";

type Side = "w" | "b";

type ReviewSummaryProps = {
  moves: ReviewMove[];
  whiteName: string;
  blackName: string;
  /** Colour of the tracked player, highlighted in the summary. */
  playerColor: Side;
  criticalCount: number;
  /** Null while it is being worked out. */
  tacticalCount: number | null;
  /** Shown under the move table (the evaluation curve). */
  chart?: ReactNode;
  /** Depth of the analysis (absent from old analyses: nothing is shown). */
  depth?: number;
  /** A count of the table was activated: opens the game on the first move of that side and class. */
  onSelectMove?: (ply: number) => void;
};

const CLASS_ORDER: DisplayClass[] = ["brilliant", "great", "book", "best", "excellent", "good", "inaccuracy", "miss", "mistake", "blunder"];
/** “Brillant” and “Excellent” are never assigned by the current pipeline, and a game may have no theory move: they are shown only if they appear. */
const OPTIONAL_CLASSES: DisplayClass[] = ["brilliant", "great", "book"];

type SideStats = {
  losses: number[];
  counts: Partial<Record<DisplayClass, number>>;
  /** Half-move (`ply`) of the first move of each class. */
  firstPly: Partial<Record<DisplayClass, number>>;
  phaseLosses: Record<GamePhase, number[]>;
};

function emptySide(): SideStats {
  return { losses: [], counts: {}, firstPly: {}, phaseLosses: { opening: [], middlegame: [], endgame: [] } };
}

/** Percentage suffix: “92.3 %” in French, “92.3%” in English. */
const percentSuffix = () => (getActiveLanguage() === "fr" ? " %" : "%");

function formatAccuracy(losses: number[]): string {
  return losses.length ? `${accuracyFromExpectedLosses(losses).toFixed(1)}${percentSuffix()}` : "-";
}

/** Game summary: accuracy, move breakdown and accuracy per phase, for both players. */
export default function ReviewSummary({
  moves,
  whiteName,
  blackName,
  playerColor,
  criticalCount,
  tacticalCount,
  chart,
  depth,
  onSelectMove,
}: ReviewSummaryProps) {
  const opening = useOpeningMatch(moves);
  const lastTheoryPly = opening?.lastTheoryPly ?? 0;

  const stats = useMemo(() => {
    const phases = phasesForMoves(moves);
    const bySide: Record<Side, SideStats> = { w: emptySide(), b: emptySide() };
    const ranges: Record<GamePhase, { from: number; to: number } | null> = { opening: null, middlegame: null, endgame: null };

    moves.forEach((move, i) => {
      const side = bySide[move.color];
      const loss = moveExpectedLoss(move);
      side.losses.push(loss);
      const shown = displayClassification(move, move.ply <= lastTheoryPly);
      side.counts[shown] = (side.counts[shown] ?? 0) + 1;
      side.firstPly[shown] ??= move.ply;
      side.phaseLosses[phases[i]].push(loss);
      const range = ranges[phases[i]];
      ranges[phases[i]] = range ? { from: range.from, to: move.moveNumber } : { from: move.moveNumber, to: move.moveNumber };
    });

    return { bySide, ranges };
  }, [moves, lastTheoryPly]);

  // First move outside known theory: the one that follows the last recognised half-move.
  const leftTheory = opening ? moves[opening.lastTheoryPly] : undefined;

  const accuracy: Record<Side, number> = {
    w: accuracyFromExpectedLosses(stats.bySide.w.losses),
    b: accuracyFromExpectedLosses(stats.bySide.b.losses),
  };

  const visibleClasses = CLASS_ORDER.filter(
    (classification) =>
      !OPTIONAL_CLASSES.includes(classification) ||
      (stats.bySide.w.counts[classification] ?? 0) + (stats.bySide.b.counts[classification] ?? 0) > 0,
  );

  // The tracked player (username from the settings) first; without a username, White then Black.
  const sides: Side[] = playerColor === "b" ? ["b", "w"] : ["w", "b"];
  const names: Record<Side, string> = { w: whiteName, b: blackName };
  const colours: Record<Side, string> = { w: tr("player.whites"), b: tr("player.blacks") };

  /** Header of a player column: username (truncated) and colour. */
  const sideHead = (name: string, colour: string) => (
    <th scope="col" title={name} className="summary-side-head">
      <span className="summary-side-name">{name}</span>
      <small>{colour}</small>
    </th>
  );

  /** Thin gauge under the accuracy: fills when the summary opens. */
  const accuracyMeter = (value: number) => <span className="accuracy-meter" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>;

  /** Count of a class: a button that opens the first such move of that player. */
  const countCell = (side: Side, classification: DisplayClass) => {
    const count = stats.bySide[side].counts[classification] ?? 0;
    const ply = stats.bySide[side].firstPly[classification];
    if (!onSelectMove || ply === undefined) return count;
    return (
      <button type="button" className="summary-count" title={tr("rv.openFirstMove", { name: names[side] })} onClick={() => onSelectMove(ply)}>
        {count}
      </button>
    );
  };

  const classTable = (
    <table className="summary-table summary-class-table" aria-label={tr("rv.moveBreakdown")}>
        <thead>
          <tr>
            <th scope="col" title={depth ? tr("rv.analysedAtDepth", { depth }) : undefined}>
              {tr("rv.classification")}
              {depth ? <small className="summary-depth">{tr("rv.analysisDepth", { depth })}</small> : null}
            </th>
            {sideHead(names[sides[0]], colours[sides[0]])}
            <th scope="col" aria-hidden="true" />
            {sideHead(names[sides[1]], colours[sides[1]])}
          </tr>
        </thead>
        <tbody>
          <tr className="summary-accuracy-row">
            <th scope="row">{tr("rv.accuracy")}</th>
            <td><CountUp value={accuracy[sides[0]]} suffix={percentSuffix()} />{accuracyMeter(accuracy[sides[0]])}</td>
            <td aria-hidden="true" />
            <td><CountUp value={accuracy[sides[1]]} suffix={percentSuffix()} />{accuracyMeter(accuracy[sides[1]])}</td>
          </tr>
          {visibleClasses.map((classification) => {
            // A zero is muted (no category colour, no link look) so the rows that hold data stand out.
            const zero = (side: Side) => (stats.bySide[side].counts[classification] ?? 0) === 0;
            const countClass = (side: Side) => [onSelectMove && !zero(side) ? "has-link" : "", zero(side) ? "is-zero" : ""].filter(Boolean).join(" ") || undefined;
            const countStyle = (side: Side) => (zero(side) ? undefined : { color: `var(--cls-${classification})` });
            return (
              <tr key={classification} className={zero("w") && zero("b") ? "summary-row-empty" : undefined}>
                <th scope="row">{classificationLabel(classification)}</th>
                <td className={countClass(sides[0])} style={countStyle(sides[0])}>{countCell(sides[0], classification)}</td>
                <td className="summary-dot-cell"><span className={`classification-dot ${classification}`} aria-hidden="true" /></td>
                <td className={countClass(sides[1])} style={countStyle(sides[1])}>{countCell(sides[1], classification)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
  );
  const phaseTable = (
    <table className="summary-table">
        <caption>{tr("rv.accuracyByPhase")}</caption>
        <thead>
          <tr>
            <th scope="col">{tr("rv.phase")}</th>
            <th scope="col" title={names[sides[0]]}>{colours[sides[0]]}</th>
            <th scope="col" title={names[sides[1]]}>{colours[sides[1]]}</th>
          </tr>
        </thead>
        <tbody>
          {PHASE_ORDER.map((phase) => {
            const range = stats.ranges[phase];
            return (
              <tr key={phase}>
                <th scope="row">
                  <span className="summary-label">
                    {PHASE_LABELS[phase]}
                    <small>{range ? (range.from === range.to ? tr("rv.moveOne", { n: range.from }) : tr("rv.moveRange", { from: range.from, to: range.to })) : tr("rv.notReached")}</small>
                  </span>
                </th>
                <td>{formatAccuracy(stats.bySide[sides[0]].phaseLosses[phase])}</td>
                <td>{formatAccuracy(stats.bySide[sides[1]].phaseLosses[phase])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
  );
  const fold = (title: string, table: ReactNode) => <details className="summary-fold"><summary>{title}</summary>{table}</details>;

  return (
    <>
      {opening && (
        <p className="summary-opening">
          <strong>{openingName(opening.name)}</strong> ({opening.eco})
          {leftTheory && (
            <>
              {", "}
              {tr("rv.leftTheory", { move: `${leftTheory.moveNumber}${leftTheory.color === "b" ? "…" : ""}`, san: frenchSan(leftTheory.san), name: leftTheory.color === "w" ? whiteName : blackName })}
            </>
          )}
        </p>
      )}

      {classTable}

      {chart}

      <div className="inspector-stat-pair">
        <article>
          <span>{tr("rv.criticalMoments")}</span>
          <strong>{criticalCount}</strong>
        </article>
        <article>
          <span>{tr("rv.tacticalMotifs")}</span>
          <strong>{tacticalCount ?? "…"}</strong>
        </article>
      </div>


      {fold(tr("rv.accuracyByPhase"), phaseTable)}
    </>
  );
}
