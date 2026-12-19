import type { CSSProperties } from "react";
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
  return <div className="training-streak">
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
    <h2 className="training-streak-title">{streak > 1 ? L(`${streak} jours d’affilée`, `${streak} days in a row`) : streak ? L("Série lancée", "Streak started") : L("Lance ta série", "Start your streak")}</h2>
    <p className="training-streak-line" role="status"><span>{todayLine}</span><span>{weekPositions} / {WEEKLY_GOAL} {L("cette semaine", "this week")}</span></p>
  </div>;
}

/** The same week in a card, for the phone's Progress tab: one design on every screen. */
export default function WeekCard({ week, dayPositions, streak }: { week: WeekDay[]; dayPositions: number; streak: number }) {
  return <section className="training-progress-card training-week-card" aria-label={L("Semaine", "Week")}>
    <StreakHeading week={week} dayPositions={dayPositions} streak={streak} />
  </section>;
}
