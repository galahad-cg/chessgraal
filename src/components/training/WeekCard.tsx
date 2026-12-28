import type { CSSProperties } from "react";
import { DAILY_GOAL, dayKey, type WeekDay } from "../../lib/dailyGoal";
import { L } from "../../lib/hints/core";
import { medalMetal } from "../../lib/themeRatings";
import { cupFor, cupName, nextStep, reachedDays, type PastWeek } from "../../lib/weekCups";
import WeekCup from "./WeekCup";

const locale = () => L("fr-FR", "en-GB");
const weekdayName = (date: Date) => new Intl.DateTimeFormat(locale(), { weekday: "long" }).format(date);

const dayState = (day: WeekDay) => day.positions >= DAILY_GOAL ? L("objectif atteint", "goal reached") : day.positions ? `${day.positions} / ${DAILY_GOAL} ${L("exercices", "exercises")}` : L("aucun exercice", "no exercise");

/** What is left today; once done, the days left to the next cup when the week still allows it. */
function todayLine(week: WeekDay[], dayPositions: number): string {
  const left = DAILY_GOAL - dayPositions;
  if (left > 0) return L(`Encore ${left} exercice(s) aujourd’hui`, `${left} more exercise(s) today`);
  const reached = reachedDays(week);
  const next = nextStep(reached);
  const daysAhead = 6 - week.findIndex((day) => dayKey(day.date) === dayKey(new Date()));
  if (!next || next.days - reached > daysAhead) return L("Objectif du jour atteint, bravo", "Today’s goal reached, well done");
  return L(`Objectif du jour atteint, encore ${next.days - reached} jour(s) pour ${medalMetal(next.cup)}`, `Today’s goal reached, ${next.days - reached} more day(s) to ${medalMetal(next.cup)}`);
}

/** The hub's heading on a large screen: this week's cup, the days in discs, what is left today. */
export function StreakHeading({ week, dayPositions }: { week: WeekDay[]; dayPositions: number }) {
  const today = dayKey(new Date());
  const cup = cupFor(reachedDays(week));
  return <div className="training-streak">
    <h2 className="sr-only">{`${L("Semaine en cours : ", "This week: ")}${cup ? cupName(cup) : L("pas encore de coupe", "no cup yet")}`}</h2>
    <WeekCup cup={cup ?? "plastic"} won={cup !== null} engraved />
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
    <p className="training-streak-line" role="status">{todayLine(week, dayPositions)}</p>
  </div>;
}

/** The cups of the past weeks, standing on a shelf; nothing before the first one is won. */
export function CupShelf({ weeks }: { weeks: PastWeek[] }) {
  if (!weeks.some((week) => cupFor(week.days))) return null;
  const monday = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long" });
  return <div className="week-shelf">
    <ol aria-labelledby="week-shelf-label">
      {weeks.map((week) => {
        const cup = cupFor(week.days);
        const label = `${L("Semaine du", "Week of")} ${monday.format(week.monday)}${L(" : ", ": ")}${cup ? `${cupName(cup)}, ` : ""}${L(`${week.days} jour(s) réussi(s)`, `${week.days} day(s) reached`)}`;
        return <li key={dayKey(week.monday)} title={label}><WeekCup cup={cup ?? "plastic"} won={cup !== null} /><span className="sr-only">{label}</span></li>;
      })}
    </ol>
    <p id="week-shelf-label">{L(`${weeks.length} dernières semaines`, `Last ${weeks.length} weeks`)}</p>
  </div>;
}

/** The same week in a card, for the phone's Progress tab: one design on every screen. */
export default function WeekCard({ week, dayPositions, weeks }: { week: WeekDay[]; dayPositions: number; weeks: PastWeek[] }) {
  return <section className="training-progress-card training-week-card" aria-label={L("Semaine", "Week")}>
    <StreakHeading week={week} dayPositions={dayPositions} />
    <CupShelf weeks={weeks} />
  </section>;
}
