import { Fragment, useEffect, useMemo, useState } from "react";
import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import { ThemePicture } from "./ThemePicture";
import { TACTIC_THEMES, exerciseThemes, puzzleIdea, type TacticThemeId } from "../../lib/tacticThemes";
import { PHASE_LABELS, PHASE_ORDER, phasesForMoves, type GamePhase } from "../../lib/phases";
import { withinMateLength, type PracticeItem } from "../../lib/trainingQueue";
import { useShownMedals } from "../../hooks/useShownMedals";
import { longestMate, medalName, type ThemeRatings } from "../../lib/themeRatings";
import type { ReviewMove } from "../../lib/types";
import { tr } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";

const SESSION_SIZE = 10;
const PAGE = 20;
/** Exercises with no recognised tactic are sorted by phase of the game; the endgame is also a theme of the puzzles, with its medal. */
type GroupId = TacticThemeId | GamePhase;
const isPhase = (id: GroupId): id is GamePhase => PHASE_ORDER.includes(id as GamePhase);

type Props = {
  items: PracticeItem[];
  /** Medals of the puzzles: shown on each theme, they set what its sessions start with and the longest mate they may ask. */
  medals: ThemeRatings;
  /** A session is in progress: a separate exercise can still be opened, but not another session started. */
  busy: boolean;
  /** `name`: the theme picked, shown as the session's title; `theme`: the one whose medal leads the session. */
  onStart: (items: PracticeItem[], name?: string, theme?: TacticThemeId) => void;
  onOpen: (move: ReviewMove) => void;
  /** Theme open on arrival (chosen from Progress). */
  initialTheme?: TacticThemeId | null;
};

const statusOf = (item: PracticeItem) => tr(item.accepted ? "thx.done" : item.attempted ? "thx.retry" : "thx.new");
const labelOf = (id: TacticThemeId) => TACTIC_THEMES.find((theme) => theme.id === id)!.label;

/** Exercises from your games sorted by tactical theme of their solution, to play one by one or in a session. */
export default function ThemeExercises({ items, medals, busy, onStart, onOpen, initialTheme = null }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useSessionState<GroupId | null>("theme-exercises-open", initialTheme);
  // A theme chosen from Progress opens even if another one was left open.
  useEffect(() => { if (initialTheme) setOpen(initialTheme); }, [initialTheme, setOpen]);
  // The longer mates can still be opened one by one.
  const shownMedal = useShownMedals();
  const mateLimit = longestMate(medals.mate?.medal ?? null);
  /** Lines displayed in the open theme: there may be hundreds, they are unrolled in batches. */
  const [limit, setLimit] = useState(PAGE);
  const tagged = useMemo(
    () => items.flatMap((item) => (item.move ? [{ item, move: item.move, themes: exerciseThemes(item.move), phase: phasesForMoves([item.move])[0] }] : [])),
    [items],
  );
  const untagged = tagged.filter((entry) => entry.themes.length === 0);
  const groups: { id: GroupId; label: string; idea: string; entries: typeof tagged }[] = [
    ...TACTIC_THEMES
      .map((theme) => ({ ...theme, entries: tagged.filter((entry) => entry.themes.includes(theme.id)) }))
      .filter((group) => group.entries.length > 0),
    ...PHASE_ORDER
      .map((phase) => ({ id: phase, label: PHASE_LABELS[phase], idea: phase === "endgame" ? puzzleIdea(phase) : t(`thx.${phase}Idea`), entries: untagged.filter((entry) => entry.phase === phase) }))
      .filter((group) => group.entries.length > 0),
  ];
  const firstPhase = groups.find((group) => isPhase(group.id))?.id;

  return (
    <div className="theme-exercises">
      <div className="training-card-heading"><div>
        <h3>{t("thx.title")}</h3>
        <p>{t("thx.intro")}</p>
      </div></div>
      {groups.length === 0 && <div className="training-empty"><p>{t("thx.empty")}</p></div>}
      {groups.map(({ id, label, idea, entries }) => {
        const expanded = open === id;
        const theme = id === "opening" || id === "middlegame" ? undefined : id;
        const medal = theme ? shownMedal(theme, medals[theme]?.medal ?? null) : null;
        const offered = entries.filter((entry) => withinMateLength(entry.item, mateLimit));
        const held = entries.length - offered.length;
        return (
          <Fragment key={id}>
          {id === firstPhase && <h4 className="theme-exercises-part">{t("thx.noTactic")}</h4>}
          <section className={`theme-group${expanded ? " is-open" : ""}`}>
            <button type="button" className="theme-group-head has-chevron" aria-expanded={expanded} onClick={() => { setOpen(expanded ? null : id); setLimit(PAGE); }}>
              {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
              <ThemePicture id={id} medal={theme ? medal : undefined} />
              <span className="theme-group-titles"><strong>{label}</strong>{medal && <span>{medalName(medal)}</span>}</span>
              <span>{t("thx.count", { count: entries.length })}</span>
            </button>
            {expanded && (
              <div className="theme-group-body">
                <p className="theme-group-idea">{idea}</p>
                <button type="button" className="secondary-button" disabled={busy || !offered.length} title={t("thx.sessionTitle", { label: label.toLowerCase(), count: Math.min(SESSION_SIZE, offered.length) })} onClick={() => onStart(offered.map((entry) => entry.item), label, theme)}>
                  <Play size={16} aria-hidden="true" />{t("thx.session", { count: Math.min(SESSION_SIZE, offered.length) })}
                </button>
                {held > 0 && <p className="training-footnote">{t("thx.longMates", { count: held, limit: mateLimit })}</p>}
                <div className="training-queue">
                  {entries.slice(0, limit).map(({ item, move, themes }) => {
                    const others = themes.filter((theme) => theme !== id).map(labelOf);
                    return (
                      <article key={`${move.fenBefore}-${move.ply}`} className="training-queue-item">
                        <QueueRowOpen label={`${t("thx.play")} · ${item.gameLabel ? `${item.gameLabel} · ` : ""}${move.moveNumber}${move.color === "w" ? "." : "…"}`} onClick={() => onOpen(move)}>
                          <strong>{item.gameLabel ? `${item.gameLabel} · ` : ""}{move.moveNumber}{move.color === "w" ? "." : "…"}</strong>
                          <span>{statusOf(item)}{others.length ? t("thx.also", { themes: others.join(", ").toLowerCase() }) : ""}</span>
                        </QueueRowOpen>
                      </article>
                    );
                  })}
                  {entries.length > limit && <button type="button" className="ghost-button training-queue-more" onClick={() => setLimit((count) => count + PAGE)}><ChevronDown size={16} aria-hidden="true" />{t("thx.more", { count: entries.length - limit })}</button>
}
                </div>
              </div>
            )}
          </section>
          </Fragment>
        );
      })}
    </div>
  );
}
