import type { ReactNode } from "react";
import type { PracticeStats } from "../../lib/trainingQueue";
import type { WeekDay } from "../../lib/dailyGoal";
import type { PastWeek } from "../../lib/weekCups";
import { L } from "../../lib/hints/core";
import { useI18n } from "../../hooks/useI18n";
import AccuracyTrend from "./AccuracyTrend";
import WeekCard, { CupShelf } from "./WeekCard";

/** “Mon jeu” tab: the week (on a phone), the cups of the past weeks, attempts, the exercises by theme with the diagnosis, and the accuracy curve. */
export default function TrainingProgressPanel({ stats, rate, dueCount, dayPositions, week, weeks, streak, showWeek, accuracyTrend, onOpenGame, children }: {
  stats: PracticeStats;
  rate: number;
  dueCount: number;
  dayPositions: number;
  week: WeekDay[];
  /** The weeks before this one, for the cup shelf. */
  weeks: PastWeek[];
  streak: number;
  /** False when the hub already shows the week next to this panel. */
  showWeek: boolean;
  accuracyTrend: Parameters<typeof AccuracyTrend>[0]["trend"];
  onOpenGame?: (gameId: string, ply?: number) => void;
  /** What the analysed games give: exercises by theme, then the diagnosis. */
  children?: ReactNode;
}) {
  const { t } = useI18n();
  // No session yet: no column of zeros, a sentence saying when the numbers will appear.
  const fresh = stats.attempts === 0 && dayPositions === 0 && streak === 0 && week.every((day) => day.positions === 0);
  return <div className="training-progress-panel">
    {showWeek ? <WeekCard week={week} dayPositions={dayPositions} weeks={weeks} /> : <CupShelf weeks={weeks} />}
    {/* With a diagnosis under it, an empty figures box would be one "nothing yet" too many. */}
    {fresh && !children && <p className="training-progress-fresh">
      <span>{L("Tes statistiques (réussites, taux) apparaîtront après ta première séance.", "Your statistics (successes, rate) will appear after your first session.")}</span>
      {/* Nothing to chart either: one empty state, not two boxes in two styles. */}
      {!accuracyTrend && <span>{t("acc.empty")}</span>}
    </p>}
    {!fresh && <div className="training-progress-metrics"><article><span>{L("Tentatives", "Attempts")}</span><strong>{stats.attempts}</strong></article><article><span>{L("Réussites", "Successes")}</span><strong>{stats.successes}</strong></article><article><span>{L("Taux", "Rate")}</span><strong>{rate}%</strong></article><article><span>{L("À réviser", "To review")}</span><strong>{dueCount}</strong></article></div>}
    {children}
    {(accuracyTrend || !fresh) && <AccuracyTrend trend={accuracyTrend} onOpen={onOpenGame} />}
  </div>;
}
