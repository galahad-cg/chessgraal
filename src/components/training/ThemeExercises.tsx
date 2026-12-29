import { useEffect, useMemo, useState } from "react";
import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import type { Difficulty } from "../../lib/adaptive";
import { TACTIC_THEMES, exerciseThemes, type TacticThemeId } from "../../lib/tacticThemes";
import { withinMateLength, type PracticeItem } from "../../lib/trainingQueue";
import type { ReviewMove } from "../../lib/types";
import { tr } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { SegmentedControl } from "../SegmentedControl";

const LEVELS: Difficulty[] = [1, 2, 3];
const SESSION_SIZE = 10;
const PAGE = 20;
/** Group of exercises with no recognised theme: they stay accessible. */
const OTHER = "other" as const;
type GroupId = TacticThemeId | typeof OTHER;

type Props = {
  items: PracticeItem[];
  levelOf: (item: PracticeItem) => Difficulty;
  /** Longest mate a session may ask; the longer ones can still be opened one by one. */
  mateLimit: number;
  /** A session is in progress: a separate exercise can still be opened, but not another session started. */
  busy: boolean;
  /** `name`: the theme picked, shown as the session's title. */
  onStart: (items: PracticeItem[], name?: string) => void;
  onOpen: (move: ReviewMove) => void;
  /** Theme open on arrival (chosen from Progress). */
  initialTheme?: TacticThemeId | null;
};

const statusOf = (item: PracticeItem) => tr(item.accepted ? "thx.done" : item.attempted ? "thx.retry" : "thx.new");
const labelOf = (id: TacticThemeId) => TACTIC_THEMES.find((theme) => theme.id === id)!.label;

/** Exercises from your games sorted by tactical theme of their solution, to play one by one or in a session, by level. */
export default function ThemeExercises({ items, levelOf, mateLimit, busy, onStart, onOpen, initialTheme = null }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useSessionState<GroupId | null>("theme-exercises-open", initialTheme);
  // A theme chosen from Progress opens even if another one was left open.
  useEffect(() => { if (initialTheme) setOpen(initialTheme); }, [initialTheme, setOpen]);
  const [level, setLevel] = useState<Difficulty | null>(null);
  /** Lines displayed in the open theme: there may be hundreds, they are unrolled in batches. */
  const [limit, setLimit] = useState(PAGE);
  const tagged = useMemo(
    () => items.flatMap((item) => (item.move ? [{ item, move: item.move, level: levelOf(item), themes: exerciseThemes(item.move) }] : [])),
    [items, levelOf],
  );
  const untagged = tagged.filter((entry) => entry.themes.length === 0);
  const groups: { id: GroupId; label: string; idea: string; entries: typeof tagged }[] = [
    ...TACTIC_THEMES
      .map((theme) => ({ ...theme, entries: tagged.filter((entry) => entry.themes.includes(theme.id)) }))
      .filter((group) => group.entries.length > 0),
    ...(untagged.length ? [{ id: OTHER, label: t("thx.other"), idea: t("thx.otherIdea"), entries: untagged }] : []),
  ];

  return (
    <div className="theme-exercises">
      <div className="training-card-heading"><div>
        <h3>{t("thx.title")}</h3>
        <p>{t("thx.intro")}</p>
      </div></div>
      {groups.length === 0 && <div className="training-empty"><p>{t("thx.empty")}</p></div>}
      {groups.map(({ id, label, idea, entries }) => {
        const expanded = open === id;
        const shown = entries.filter((entry) => level === null || entry.level === level);
        const offered = shown.filter((entry) => withinMateLength(entry.item, mateLimit));
        const held = shown.length - offered.length;
        return (
          <section key={id} className={`theme-group${expanded ? " is-open" : ""}`}>
            <button type="button" className="theme-group-head has-chevron" aria-expanded={expanded} onClick={() => { setOpen(expanded ? null : id); setLevel(null); setLimit(PAGE); }}>
              {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
              <strong>{label}</strong>
              <span>{t("thx.count", { count: entries.length })}</span>
            </button>
            {expanded && (
              <div className="theme-group-body">
                <p className="theme-group-idea">{idea}</p>
                <SegmentedControl label={t("thx.level")} value={level} onChange={(value) => { setLevel(value); setLimit(PAGE); }} options={[
                  { value: null, label: t("thx.all"), count: entries.length },
                  ...LEVELS.map((value) => {
                    const count = entries.filter((entry) => entry.level === value).length;
                    return { value, label: t("thx.levelOne", { level: value }), count, disabled: !count };
                  }),
                ]} />
                <button type="button" className="secondary-button" disabled={busy || !offered.length} title={t("thx.sessionTitle", { label: label.toLowerCase(), count: Math.min(SESSION_SIZE, offered.length) })} onClick={() => onStart(offered.map((entry) => entry.item), id === OTHER ? undefined : label)}>
                  <Play size={16} aria-hidden="true" />{t("thx.session", { count: Math.min(SESSION_SIZE, offered.length) })}
                </button>
                {held > 0 && <p className="training-footnote">{t("thx.longMates", { count: held, limit: mateLimit })}</p>}
                <div className="training-queue">
                  {shown.slice(0, limit).map(({ item, move, level: itemLevel, themes }) => {
                    const others = themes.filter((theme) => theme !== id).map(labelOf);
                    return (
                      <article key={`${move.fenBefore}-${move.ply}`} className="training-queue-item">
                        <QueueRowOpen label={`${t("thx.play")} · ${item.gameLabel ? `${item.gameLabel} · ` : ""}${move.moveNumber}${move.color === "w" ? "." : "…"}`} onClick={() => onOpen(move)}>
                          <strong>{item.gameLabel ? `${item.gameLabel} · ` : ""}{move.moveNumber}{move.color === "w" ? "." : "…"}</strong>
                          <span>{t("thx.itemLine", { level: itemLevel, status: statusOf(item) })}{others.length ? t("thx.also", { themes: others.join(", ").toLowerCase() }) : ""}</span>
                        </QueueRowOpen>
                      </article>
                    );
                  })}
                  {shown.length > limit && <button type="button" className="tertiary-button training-queue-more" onClick={() => setLimit((count) => count + PAGE)}><ChevronDown size={16} aria-hidden="true" />{t("thx.more", { count: shown.length - limit })}</button>
}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
