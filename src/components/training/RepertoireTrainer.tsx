import { useEffect, useMemo, useState } from "react";
import { Play } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import type { ReviewMove } from "../../lib/types";
import { useI18n } from "../../hooks/useI18n";
import {
  REPERTOIRE_MIN_GAMES,
  REPERTOIRE_SESSION_SIZE,
  groupByOpening,
  loadRepertoireState,
  pickRepertoire,
  repertoireToMove,
  summarizeRepertoire,
  type RepertoireColor,
  type RepertoireLine,
} from "../../lib/repertoire";

type Props = {
  /** Repertoire positions drawn from the analysed games (White and Black). */
  lines: RepertoireLine[];
  /** A session is in progress: another cannot be started. */
  busy: boolean;
  onStart: (moves: ReviewMove[]) => void;
  /** Session over the whole repertoire: left out where the central card of a large screen already launches it. */
  withSession?: boolean;
  /** No followed player: the repertoire is built from the user's own moves, so the empty state points to the settings. */
  noPlayer?: boolean;
};

const COLORS = [
  { id: "w", label: "opening.white" },
  { id: "b", label: "opening.black" },
] as const satisfies { id: RepertoireColor; label: string }[];

/** Opening repertoire: your own moves (drawn from your analysed games) to replay from memory, with spaced reviews. */
export default function RepertoireTrainer({ lines, busy, onStart, withSession = true, noPlayer = false }: Props) {
  const { t } = useI18n();
  const [state, setState] = useState(loadRepertoireState);
  // The tab stays mounted during the session: the tracking is read again at the end, otherwise the next session draws the same positions again.
  useEffect(() => { if (!busy) setState(loadRepertoireState()); }, [busy]);

  const now = Date.now();
  const summary = useMemo(() => summarizeRepertoire(lines, state, Date.now()), [lines, state]);
  const byColor = useMemo(() => COLORS.map((color) => ({ ...color, groups: groupByOpening(lines.filter((line) => line.color === color.id)) })).filter((color) => color.groups.length), [lines]);

  function start(options: { color?: RepertoireColor; opening?: string | null }) {
    const fresh = loadRepertoireState();
    setState(fresh);
    const moves = pickRepertoire(lines, fresh, options).flatMap((line) => repertoireToMove(line) ?? []);
    if (moves.length) onStart(moves);
  }

  return (
    <div className="theme-exercises">
      <div className="training-card-heading"><div>
        <h3>{t("rep.title")}</h3>
        <p>{t("rep.intro", { n: REPERTOIRE_MIN_GAMES })}</p>
      </div></div>
      {!lines.length ? (
        <div className="training-empty"><p>{t(noPlayer ? "rep.noPlayer" : "rep.empty")}</p></div>
      ) : (
        <>
          <div className="training-progress-metrics">
            <article><span>{t("rep.positions")}</span><strong>{summary.total}</strong></article>
            <article><span>{t("rep.solid")}</span><strong>{summary.solid}</strong></article>
            <article><span>{t("rep.due")}</span><strong>{summary.due}</strong></article>
          </div>
          {withSession && <button type="button" className="primary-button" disabled={busy} onClick={() => start({})}>
            <Play size={16} aria-hidden="true" />{t("rep.session",{ count: Math.min(REPERTOIRE_SESSION_SIZE, lines.length) })}
          </button>}
          {byColor.map((color) => (
            <section key={color.id}>
              <div className="training-card-heading"><div><h3>{t(color.label)}</h3></div></div>
              <div className="training-queue">
                {color.groups.map((group) => {
                  const groupSummary = summarizeRepertoire(group.lines, state, now);
                  return (
                    <article key={group.opening ?? "autres"} className="training-queue-item">
                      <QueueRowOpen label={`${t("rep.sessionShort")} · ${group.opening ?? t("rep.others")}`} disabled={busy} onClick={() => start({ color: color.id, opening: group.opening })}>
                        <strong>{group.opening ?? t("rep.others")}</strong>
                        <span>{t("rep.groupLine", { positions: group.lines.length, solid: groupSummary.solid, due: groupSummary.due })}</span>
                      </QueueRowOpen>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

    </div>
  );
}
