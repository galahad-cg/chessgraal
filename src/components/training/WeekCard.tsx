import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { DAILY_GOAL, dayKey, type WeekDay } from "../../lib/dailyGoal";
import { L } from "../../lib/hints/core";
import { cupFor, cupName, nextCup, reachedDays, type PastWeek } from "../../lib/weekCups";
import DoneSeal from "./DoneSeal";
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

/** The week, a plain heading (nothing to click, so no frame), above the launches on a large screen, in the panel on a phone: this week's cup with the shadow of the next one beside it (its material stays a surprise), the days in discs, what is left today; once the goal is reached, today carries the seal of the cards already done. */
export function StreakHeading({ week, dayPositions }: { week: WeekDay[]; dayPositions: number }) {
  const today = dayKey(new Date());
  const cup = cupFor(reachedDays(week));
  const next = nextCup(week);
  const reached = dayPositions >= DAILY_GOAL;
  return <div className="training-week"><div className="training-streak" data-reached={reached || undefined}>
    <div className="training-streak-cups">
      <WeekCup cup={cup ?? "plastic"} won={cup !== null} engraved />
      {next && <div className="training-streak-next"><ChevronRight size={22} aria-hidden="true" /><WeekCup cup={next} won={false} /></div>}
    </div>
    <div className="training-streak-body">
      <h2 className="training-streak-title">{L("Cette semaine", "This week")}<span className="sr-only">{`${L(" : ", ": ")}${cup ? cupName(cup) : L("pas encore de coupe", "no cup yet")}${next ? L(". La prochaine est encore dans l’ombre", ". The next one is still in the shadows") : ""}`}</span></h2>
      <p className="training-streak-line" role="status">{todayLine(dayPositions)}</p>
      <ol className="training-streak-days" aria-label={L("Semaine", "Week")}>
        {week.map((day, index) => {
          const key = dayKey(day.date);
          const name = weekdayName(day.date);
          const classes = [day.positions >= DAILY_GOAL ? "is-reached" : day.practised ? "is-started" : "", day.practised && week[index - 1]?.practised ? "is-linked" : ""].join(" ").trim();
          return <li key={key} className={classes || undefined} aria-current={key === today ? "date" : undefined} style={key === today ? { "--goal": `${Math.min(100, dayPositions / DAILY_GOAL * 100)}%` } as CSSProperties : undefined}>
            {reached && key === today ? <DoneSeal /> : <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>}
            <span className="sr-only">{`${name}${L(" : ", ": ")}${dayState(day)}`}</span>
          </li>;
        })}
      </ol>
    </div>
  </div></div>;
}

/** The cups of the past weeks, a low card of the “Mon jeu” tab. It starts at the first one won: no empty week before it. */
export function CupShelf({ weeks: past }: { weeks: PastWeek[] }) {
  const first = past.findIndex((week) => cupFor(week.days));
  if (first < 0) return null;
  const weeks = past.slice(first);
  const monday = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long" });
  return <div className="week-shelf">
    <p id="week-shelf-label">{weeks.length === 1 ? L("Semaine dernière", "Last week") : L(`${weeks.length} dernières semaines`, `Last ${weeks.length} weeks`)}</p>
    <ol aria-labelledby="week-shelf-label">
      {weeks.map((week) => {
        const cup = cupFor(week.days);
        const label = `${L("Semaine du", "Week of")} ${monday.format(week.monday)}${L(" : ", ": ")}${cup ? `${cupName(cup)}, ` : ""}${L(`objectif atteint ${week.days} jour(s) sur 7`, `goal reached ${week.days} day(s) out of 7`)}`;
        return <li key={dayKey(week.monday)} title={label}><WeekCup cup={cup ?? "plastic"} won={cup !== null} /><span className="sr-only">{label}</span></li>;
      })}
    </ol>
  </div>;
}

/** The same heading for the phone's Progress tab, with the shelf under it. */
export default function WeekCard({ week, dayPositions, weeks }: { week: WeekDay[]; dayPositions: number; weeks: PastWeek[] }) {
  return <section className="training-week-card" aria-label={L("Semaine", "Week")}>
    <StreakHeading week={week} dayPositions={dayPositions} />
    <CupShelf weeks={weeks} />
  </section>;
}
