import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { DAILY_GOAL, dayKey, type WeekDay } from "../../lib/dailyGoal";
import { L } from "../../lib/hints/core";
import { cupFor, cupName, nextCup, reachedDays, type PastWeek } from "../../lib/weekCups";
import WeekCup from "./WeekCup";

const locale = () => L("fr-FR", "en-GB");
const weekdayName = (date: Date) => new Intl.DateTimeFormat(locale(), { weekday: "long" }).format(date);

const dayState = (day: WeekDay) => day.positions >= DAILY_GOAL ? L("objectif atteint", "goal reached") : day.positions ? `${day.positions} / ${DAILY_GOAL} ${L("exercices", "exercises")}` : L("aucun exercice", "no exercise");

/** What is left today. */
function todayLine(dayPositions: number): string {
  const left = DAILY_GOAL - dayPositions;
  if (left > 0) return L(`Encore ${left} exercice(s) aujourd’hui`, `${left} more exercise(s) today`);
  return L("Objectif du jour atteint", "Today’s goal reached");
}

/** The hub's heading on a large screen: this week's cup with the shadow of the next one beside it (its material stays a surprise), the days in discs, what is left today. */
export function StreakHeading({ week, dayPositions }: { week: WeekDay[]; dayPositions: number }) {
  const today = dayKey(new Date());
  const cup = cupFor(reachedDays(week));
  const next = nextCup(week);
  return <div className="training-streak">
    <h2 className="sr-only">{`${L("Semaine en cours : ", "This week: ")}${cup ? cupName(cup) : L("pas encore de coupe", "no cup yet")}${next ? L(". La prochaine est encore dans l’ombre", ". The next one is still in the shadows") : ""}`}</h2>
    <div className="training-streak-cups">
      <WeekCup cup={cup ?? "plastic"} won={cup !== null} engraved />
      {next && <div className="training-streak-next"><ChevronRight size={30} aria-hidden="true" /><WeekCup cup={next} won={false} shadow /></div>}
    </div>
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
    <p className="training-streak-line" role="status">{todayLine(dayPositions)}</p>
  </div>;
}

/** The cups of the past weeks, standing on a shelf that starts at the first one won: no empty week before it. */
export function CupShelf({ weeks: past }: { weeks: PastWeek[] }) {
  const first = past.findIndex((week) => cupFor(week.days));
  if (first < 0) return null;
  const weeks = past.slice(first);
  const monday = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long" });
  return <div className="week-shelf">
    <ol aria-labelledby="week-shelf-label">
      {weeks.map((week) => {
        const cup = cupFor(week.days);
        const label = `${L("Semaine du", "Week of")} ${monday.format(week.monday)}${L(" : ", ": ")}${cup ? `${cupName(cup)}, ` : ""}${L(`objectif atteint ${week.days} jour(s) sur 7`, `goal reached ${week.days} day(s) out of 7`)}`;
        return <li key={dayKey(week.monday)} title={label}><WeekCup cup={cup ?? "plastic"} won={cup !== null} /><span className="sr-only">{label}</span></li>;
      })}
    </ol>
    <p id="week-shelf-label">{weeks.length === 1 ? L("Semaine dernière", "Last week") : L(`${weeks.length} dernières semaines`, `Last ${weeks.length} weeks`)}</p>
  </div>;
}

/** The same week in a card, for the phone's Progress tab: one design on every screen. */
export default function WeekCard({ week, dayPositions, weeks }: { week: WeekDay[]; dayPositions: number; weeks: PastWeek[] }) {
  return <section className="training-progress-card training-week-card" aria-label={L("Semaine", "Week")}>
    <StreakHeading week={week} dayPositions={dayPositions} />
    <CupShelf weeks={weeks} />
  </section>;
}
