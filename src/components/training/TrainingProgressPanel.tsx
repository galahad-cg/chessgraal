import { Dumbbell } from "lucide-react";
import { DIFFICULTY_LABELS, type assessLevel } from "../../lib/adaptive";
import type { PracticeStats } from "../../lib/trainingQueue";
import type { WeaknessId } from "../../lib/diagnostic";
import { DAILY_GOAL } from "../../lib/dailyGoal";
import { L } from "../../lib/hints/core";
import { useI18n } from "../../hooks/useI18n";
import AccuracyTrend from "./AccuracyTrend";

const WEEKLY_GOAL = 50;

/** “Progrès” tab of the Bilan: attempts, goals, streak, weak point no. 1 and the accuracy curve. */
export default function TrainingProgressPanel({ stats, rate, dueCount, level, dayPositions, weeklyPositions, streak, topWeakness, topWeaknessCount, sessionActive, onTrain, accuracyTrend, onOpenGame }: {
  stats: PracticeStats;
  rate: number;
  dueCount: number;
  level: ReturnType<typeof assessLevel>;
  dayPositions: number;
  weeklyPositions: number;
  streak: number;
  topWeakness: { id: WeaknessId; title: string; summary: string } | null;
  topWeaknessCount: number;
  sessionActive: boolean;
  onTrain: (id: WeaknessId) => void;
  accuracyTrend: Parameters<typeof AccuracyTrend>[0]["trend"];
  onOpenGame?: (gameId: string, ply?: number) => void;
}) {
  const { t } = useI18n();
  const goalReached = dayPositions >= DAILY_GOAL;
  // No session yet: no column of zeros, a sentence saying when the numbers will appear (the daily goal stays, it is a target).
  const fresh = stats.attempts === 0 && dayPositions === 0 && weeklyPositions === 0 && streak === 0;
  return <div className="training-progress-panel">
    {fresh && <p className="training-progress-fresh">{L("Tes statistiques (réussites, taux, série) apparaîtront après ta première séance.", "Your statistics (successes, rate, streak) will appear after your first session.")}</p>}
    {!fresh && <div className="training-progress-metrics"><article><span>{L("Tentatives", "Attempts")}</span><strong>{stats.attempts}</strong></article><article><span>{L("Réussites", "Successes")}</span><strong>{stats.successes}</strong></article><article><span>{L("Taux", "Rate")}</span><strong>{rate}%</strong></article><article><span>{L("À réviser", "To review")}</span><strong>{dueCount}</strong></article></div>}
    {!fresh && <p className="training-footnote" title={`${level.reasons.join(" ")} ${L("Le niveau monte seulement après au moins 5 tentatives sans aide importante à chaque niveau.", "The level only goes up after at least 5 attempts without significant help at each level.")}`}>{L(`Niveau ${level.level} sur 3`, `Level ${level.level} of 3`)} · {DIFFICULTY_LABELS[level.level]}</p>}
    <section className="training-progress-card"><div><span className="review-eyebrow">{L("OBJECTIF DU JOUR", "TODAY’S GOAL")}</span><p>{Math.min(dayPositions, DAILY_GOAL)} / {DAILY_GOAL} positions · {goalReached ? L("atteint, bravo !", "reached, well done!") : L("dans les sessions terminées", "in completed sessions")}</p><div className="training-goal-track" role="progressbar" aria-label={L("Objectif du jour", "Daily goal")} aria-valuemin={0} aria-valuemax={DAILY_GOAL} aria-valuenow={Math.min(DAILY_GOAL, dayPositions)}><i style={{ width: `${Math.min(100, dayPositions / DAILY_GOAL * 100)}%` }} /></div></div></section>
    {!fresh && <section className="training-progress-card"><div><span className="review-eyebrow">{L("OBJECTIF HEBDOMADAIRE", "WEEKLY GOAL")}</span><p>{weeklyPositions} / {WEEKLY_GOAL} {L("positions dans les sessions terminées", "positions in completed sessions")}</p><div className="training-goal-track" role="progressbar" aria-label={L("Objectif hebdomadaire", "Weekly goal")} aria-valuemin={0} aria-valuemax={WEEKLY_GOAL} aria-valuenow={Math.min(WEEKLY_GOAL, weeklyPositions)}><i style={{ width: `${Math.min(100, weeklyPositions / WEEKLY_GOAL * 100)}%` }} /></div></div></section>}
    {!fresh && <div className="training-streak"><span className="training-streak-icon" aria-hidden="true">✦</span><strong>{streak} {streak === 1 ? L("jour", "day") : L("jours", "days")}</strong><span>{L("de série active", "current streak")}</span></div>}
    {topWeakness && <section className="training-progress-card training-weak-card"><div>
      <span className="review-eyebrow">{L("TON POINT FAIBLE N°1", "YOUR NO. 1 WEAKNESS")}</span>
      <p><strong>{topWeakness.title}</strong></p>
      <p>{topWeakness.summary}</p>
      {!sessionActive && <button type="button" className="secondary-button" onClick={() => onTrain(topWeakness.id)} disabled={!topWeaknessCount} title={t("stat.trainTitle", { count: Math.min(topWeaknessCount, 10) })}><Dumbbell size={16} aria-hidden="true" />{L("S’entraîner", "Train")} · {Math.min(topWeaknessCount, 10)}</button>}
    </div></section>}
    <AccuracyTrend trend={accuracyTrend} onOpen={onOpenGame} />
  </div>;
}
