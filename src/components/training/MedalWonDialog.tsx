import { BookOpen, Crown, Flame, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { L } from "../../lib/hints/core";
import { lastCount, nextMedal, type MasteryKind } from "../../lib/mastery";
import type { AwardId, MedalAward } from "../../lib/medalAwards";
import { TACTIC_THEMES, type TacticThemeId } from "../../lib/tacticThemes";
import { medalAbove, medalName, type MedalId, type ThemeRatings } from "../../lib/themeRatings";
import Medal from "./Medal";
import { Confetti } from "./SessionCelebration";
import { sessionLine } from "./SessionSummaryDialog";
import { THEME_ICON } from "./ThemeMedal";
import type { SessionRecord } from "./trainingSessions";
import { WeekDialog } from "./WeekRecapDialog";

const WORKSHOP: Record<MasteryKind, { icon: LucideIcon; label: () => string }> = {
  traps: { icon: Flame, label: () => L("Pièges", "Traps") },
  openings: { icon: BookOpen, label: () => L("Ouvertures", "Openings") },
  endgames: { icon: Crown, label: () => L("Finales", "Endgames") },
};
const isWorkshop = (id: AwardId): id is MasteryKind => id in WORKSHOP;
const labelOf = (id: AwardId): string => (isWorkshop(id) ? WORKSHOP[id].label() : TACTIC_THEMES.find((theme) => theme.id === id)?.label ?? "");

function wonTitle(medal: MedalId): string {
  const name: Record<MedalId, string> = {
    plastic: L("Médaille en plastique", "Plastic medal"),
    wood: L("Médaille en bois", "Wooden medal"),
    bronze: L("Médaille de bronze", "Bronze medal"),
    silver: L("Médaille d’argent", "Silver medal"),
    gold: L("Médaille d’or", "Gold medal"),
    platinum: L("Médaille de platine", "Platinum medal"),
    diamond: L("Médaille de diamant", "Diamond medal"),
  };
  return L(`${name[medal]} débloquée !`, `${name[medal]} unlocked!`);
}

/** What the medal after this one still asks for. */
function nextLine({ id, to }: MedalAward, themes: ThemeRatings): string {
  const above = medalAbove(to);
  if (!above) return L("C’est la plus haute médaille.", "This is the highest medal.");
  if (isWorkshop(id)) {
    const count = lastCount(id);
    const next = count && nextMedal(count.learned, count.total, to);
    return next ? L(`${medalName(next.id)} : encore ${next.left} à apprendre`, `${medalName(next.id)}: ${next.left} more to learn`) : "";
  }
  const rated = themes[id];
  if (!rated) return "";
  const elo = Math.max(0, Math.ceil(above.from - rated.rating));
  const puzzles = Math.max(0, above.puzzles - rated.played);
  const needs = [
    elo > 0 ? `${elo} Elo` : "",
    puzzles > 0 ? L(`${puzzles} problème(s)`, `${puzzles} puzzle(s)`) : "",
  ].filter(Boolean).join(L(" et ", " and "));
  return needs ? L(`${medalName(above.id)} : encore ${needs}`, `${medalName(above.id)}: ${needs} to go`) : "";
}

const wait = (seconds: number) => ({ "--wait": `${seconds.toFixed(2)}s` }) as CSSProperties;

/** The medal held until now turns over like a coin into the new one. */
function Flip({ award: { id, from, to }, delay }: { award: MedalAward; delay: number }) {
  const icon = isWorkshop(id) ? WORKSHOP[id].icon : THEME_ICON[id as TacticThemeId];
  return <div className="medal-flip" style={wait(delay)}>
    <div className="medal-coin"><span><Medal icon={icon} medal={from} /></span><span><Medal icon={icon} medal={to} /></span></div>
  </div>;
}

/** Every medal of a session in one window, once the session is over; or the one of a workshop on leaving it. */
export default function MedalWonDialog({ awards, themes, record, onClose }: {
  awards: MedalAward[];
  themes: ThemeRatings;
  /** The session that earned them, finished or abandoned; none for the traps, the openings and the problem of the day. */
  record: SessionRecord | null;
  onClose: () => void;
}) {
  const [first] = awards;
  const single = awards.length === 1;
  // Several turn one after the other, all within about four seconds; the title and the confetti come with the last one.
  const step = awards.length === 2 ? 1.2 : Math.min(.6, 2 / Math.max(1, awards.length - 1));
  const end = single ? 1.6 : .6 + step * (awards.length - 1) + 1.1;
  const reveal = (content: ReactNode, delay = end) => <span className="medal-reveal" style={wait(delay)}>{content}</span>;
  const eyebrow = record
    ? record.status === "abandoned" ? L("SÉANCE ABANDONNÉE", "SESSION ABANDONED") : L("SÉANCE TERMINÉE", "SESSION FINISHED")
    : single && isWorkshop(first.id) ? labelOf(first.id).toUpperCase() : null;
  const next = single ? nextLine(first, themes) : "";

  return <WeekDialog
    className="medal-award"
    overScreen={record !== null}
    onClose={onClose}
    before={<div className="session-celebration">
      <Confetti after={end - .1} />
      <div className="medal-row" data-count={single ? undefined : awards.length} data-columns={single ? undefined : awards.length === 2 || awards.length === 4 ? 2 : 3}>
        {awards.map((award, index) => {
          const delay = .6 + index * step;
          return <div key={award.id} className="medal-won">
            <Flip award={award} delay={delay} />
            {!single && reveal(<><strong>{labelOf(award.id)}</strong><small>{medalName(award.to)}</small></>, delay + 1)}
          </div>;
        })}
      </div>
    </div>}
    eyebrow={eyebrow}
    title={reveal(single ? wonTitle(first.to) : L(`${awards.length} médailles débloquées !`, `${awards.length} medals unlocked!`))}
    line={<>
      {single && !(eyebrow && !record) && <strong>{reveal(labelOf(first.id))}</strong>}
      {next && reveal(next, end + .2)}
      {record && <span>{sessionLine(record, true)}</span>}
    </>}
  />;
}
