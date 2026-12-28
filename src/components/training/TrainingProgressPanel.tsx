import type { ReactNode } from "react";
import { DIFFICULTY_LABELS, type assessLevel } from "../../lib/adaptive";
import type { PracticeStats } from "../../lib/trainingQueue";
import type { WeekDay } from "../../lib/dailyGoal";
import type { PastWeek } from "../../lib/weekCups";
import { L } from "../../lib/hints/core";
import { useI18n } from "../../hooks/useI18n";
import AccuracyTrend from "./AccuracyTrend";
import WeekCard from "./WeekCard";

/** “Progrès” tab of the Bilan: attempts, goals, streak (on a phone), the diagnosis and the accuracy curve. */
export default function TrainingProgressPanel({ stats, rate, dueCount, level, dayPositions, week, weeks, streak, showWeek, accuracyTrend, onOpenGame, children }: {
  stats: PracticeStats;
  rate: number;
  dueCount: number;
  level: ReturnType<typeof assessLevel>;
  dayPositions: number;
  week: WeekDay[];
  /** The weeks before this one, for the cup shelf. */
  weeks: PastWeek[];
  streak: number;
  /** False when the hub already shows the week next to this panel. */
  showWeek: boolean;
  accuracyTrend: Parameters<typeof AccuracyTrend>[0]["trend"];
  onOpenGame?: (gameId: string, ply?: number) => void;
  /** The diagnosis of the analysed games. */
  children?: ReactNode;
}) {
  const { t } = useI18n();
  // No session yet: no column of zeros, a sentence saying when the numbers will appear.
  const fresh = stats.attempts === 0 && dayPositions === 0 && streak === 0 && week.every((day) => day.positions === 0);
  return <div className="training-progress-panel">
    {showWeek && <WeekCard week={week} dayPositions={dayPositions} weeks={weeks} />}
    {/* With a diagnosis under it, an empty figures box would be one "nothing yet" too many. */}
    {fresh && !children && <p className="training-progress-fresh">
      <span>{L("Tes statistiques (réussites, taux) apparaîtront après ta première séance.", "Your statistics (successes, rate) will appear after your first session.")}</span>
      {/* Nothing to chart either: one empty state, not two boxes in two styles. */}
      {!accuracyTrend && <span>{t("acc.empty")}</span>}
    </p>}
    {!fresh && <div className="training-progress-metrics"><article><span>{L("Tentatives", "Attempts")}</span><strong>{stats.attempts}</strong></article><article><span>{L("Réussites", "Successes")}</span><strong>{stats.successes}</strong></article><article><span>{L("Taux", "Rate")}</span><strong>{rate}%</strong></article><article><span>{L("À réviser", "To review")}</span><strong>{dueCount}</strong></article></div>}
    {!fresh && <p className="training-footnote" title={`${level.reasons.join(" ")} ${L("Le niveau monte seulement après au moins 5 tentatives sans aide importante à chaque niveau.", "The level only goes up after at least 5 attempts without significant help at each level.")}`}>{L(`Niveau ${level.level} sur 3`, `Level ${level.level} of 3`)} · {DIFFICULTY_LABELS[level.level]}</p>}
    {children}
    {(accuracyTrend || !fresh) && <AccuracyTrend trend={accuracyTrend} onOpen={onOpenGame} />}
  </div>;
}
