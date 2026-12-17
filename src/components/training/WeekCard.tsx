import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { DAILY_GOAL, WEEKLY_GOAL, dayKey, type WeekDay } from "../../lib/dailyGoal";
import { L } from "../../lib/hints/core";

const weekdayName = (date: Date) => new Intl.DateTimeFormat(L("fr-FR", "en-GB"), { weekday: "long" }).format(date);

const dayState = (day: WeekDay) => day.positions >= DAILY_GOAL ? L("objectif atteint", "goal reached") : day.positions ? `${day.positions} / ${DAILY_GOAL} ${L("exercices", "exercises")}` : L("aucun exercice", "no exercise");

/** The hub's heading on a large screen: the week in discs, the streak as the title, what is left today. */
export function StreakHeading({ week, dayPositions, streak }: { week: WeekDay[]; dayPositions: number; streak: number }) {
  const today = dayKey(new Date());
  const left = DAILY_GOAL - dayPositions;
  const weekPositions = week.reduce((sum, day) => sum + day.positions, 0);
  const todayLine = left <= 0 ? L("Objectif du jour atteint, bravo", "Today’s goal reached, well done") : L(`Encore ${left} exercice(s) aujourd’hui`, `${left} more exercise(s) today`);
  return <>
    <ol className="training-streak-days" aria-label={L("Semaine", "Week")}>
      {week.map((day, index) => {
        const key = dayKey(day.date);
        const name = weekdayName(day.date);
        const classes = [day.positions >= DAILY_GOAL ? "is-reached" : day.practised ? "is-started" : "", day.practised && week[index - 1]?.practised ? "is-linked" : ""].join(" ").trim();
        return <li key={key} className={classes || undefined} aria-current={key === today ? "date" : undefined} style={key === today ? { "--goal": `${Math.min(100, dayPositions / DAILY_GOAL * 100)}%` } as CSSProperties : undefined}>
          <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
          <span className="sr-only">{`${name}${L(" : ", ": ")}${dayState(day)}`}</span>
        </li>;
      })}
    </ol>
    <h2>{streak > 1 ? L(`${streak} jours d’affilée`, `${streak} days in a row`) : streak ? L("Série lancée", "Streak started") : L("Lance ta série", "Start your streak")}</h2>
    <p role="status">{todayLine} · {weekPositions} / {WEEKLY_GOAL} {L("cette semaine", "this week")}</p>
  </>;
}

/** The week at a glance: the streak, one dot per day, today's and the week's goals. */
export default function WeekCard({ week, dayPositions, streak }: { week: WeekDay[]; dayPositions: number; streak: number }) {
  const today = dayKey(new Date());
  const reached = dayPositions >= DAILY_GOAL;
  const weekPositions = week.reduce((sum, day) => sum + day.positions, 0);
  return <section className="training-progress-card training-week-card" aria-label={L("Semaine", "Week")}>
    <p className="training-week-streak">
      {streak ? <>
        <strong>{L("Série en cours", "Current streak")}</strong>
        <span><b>{streak}</b> {streak === 1 ? L("jour", "day") : L("jours", "days")}</span>
      </> : <strong className="training-week-start">{L("Lance ta série", "Start your streak")}</strong>}
    </p>
    <ol className="training-week-days">
      {week.map((day) => {
        const key = dayKey(day.date);
        const done = day.positions >= DAILY_GOAL;
        const name = weekdayName(day.date);
        return <li key={key} className={done ? "is-reached" : day.practised ? "is-started" : key > today ? "is-ahead" : undefined} aria-current={key === today ? "date" : undefined}>
          <span className="training-week-dot" aria-hidden="true">{done ? <Check size={16} strokeWidth={3} /> : day.practised ? <i /> : null}</span>
          <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
          <span className="sr-only">{`${name}${L(" : ", ": ")}${dayState(day)}`}</span>
        </li>;
      })}
    </ol>
    <p className="training-week-foot">
      <span>{L("Aujourd’hui", "Today")} · {reached ? L("objectif atteint, bravo !", "goal reached, well done!") : `${dayPositions} / ${DAILY_GOAL} ${L("exercices", "exercises")}`}</span>
      <span>{L("Semaine", "Week")} · {weekPositions} / {WEEKLY_GOAL}</span>
    </p>
    <div className="training-goal-track" role="progressbar" aria-label={L("Objectif du jour", "Daily goal")} aria-valuemin={0} aria-valuemax={DAILY_GOAL} aria-valuenow={Math.min(DAILY_GOAL, dayPositions)}><i style={{ width: `${Math.min(100, dayPositions / DAILY_GOAL * 100)}%` }} /></div>
  </section>;
}
