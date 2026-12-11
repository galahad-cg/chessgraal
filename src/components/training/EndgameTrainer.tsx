import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight, Play, Shuffle } from "lucide-react";
import { Loader } from "../Loader";
import { L } from "../../lib/hints/core";
import type { ReviewMove } from "../../lib/types";
import {
  ENDGAME_FAMILIES,
  ENDGAME_GOAL_LABELS,
  ENDGAME_SESSION_SIZE,
  dueEndgameCount,
  endgameStatus,
  endgameToMove,
  loadEndgames,
  loadEndgameState,
  pickEndgames,
  type EndgameDrill,
  type EndgameFamily,
  type EndgameStatus,
} from "../../lib/endgames";

type Props = {
  /** A session is in progress: another cannot be started. */
  busy: boolean;
  onStart: (moves: ReviewMove[]) => void;
  /** Takes the place of “Mixed session”: the paused session, or nothing on a large screen (the central card launches there). */
  resume?: ReactNode;
};

const STATUS_LABELS: Record<EndgameStatus, string> = {
  get new() { return L("Nouvelle", "New"); },
  get due() { return L("À revoir", "To review"); },
  get solid() { return L("Acquise", "Mastered"); },
};

/** Fundamental endgames: theory positions judged by the engine, with spaced reviews, by family of your choice. */
export default function EndgameTrainer({ busy, onStart, resume }: Props) {
  const [drills, setDrills] = useState<EndgameDrill[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState(loadEndgameState);
  // The tab stays mounted during the session: the tracking is read again at the end, otherwise the next session draws the same endgames again.
  useEffect(() => { if (!busy) setState(loadEndgameState()); }, [busy]);
  useEffect(() => {
    let cancelled = false;
    loadEndgames().then((list) => { if (!cancelled) setDrills(list); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);

  const now = Date.now();
  const due = drills ? dueEndgameCount(state, drills, now) : 0;
  const solid = drills ? drills.filter((drill) => endgameStatus(state, drill.id, now) === "solid").length : 0;
  const byFamily = useMemo(
    () => ENDGAME_FAMILIES.map((family) => ({ ...family, drills: (drills ?? []).filter((drill) => drill.family === family.id) })).filter((family) => family.drills.length),
    [drills],
  );

  const [open, setOpen] = useSessionState<Set<EndgameFamily>>("endgame-families-open", new Set());
  const toggle = (id: EndgameFamily) => setOpen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });

  function start(family: EndgameFamily | null) {
    if (!drills) return;
    const fresh = loadEndgameState();
    setState(fresh);
    const moves = pickEndgames(drills, fresh, { family }).flatMap((drill) => endgameToMove(drill) ?? []);
    if (moves.length) onStart(moves);
  }

  function startDrill(drill: EndgameDrill) {
    const move = endgameToMove(drill);
    if (move) onStart([move]);
  }

  return (
    <div className="theme-exercises">
      <div className="training-card-heading"><div>
        <h3>{L("Finales fondamentales", "Fundamental endgames")}</h3>
        <p>{L("Des positions de théorie : le but est annoncé (gagner ou annuler), à toi de trouver le coup qui le garde. Stockfish juge ton coup. Plusieurs coups peuvent convenir.", "Theory positions: the goal is announced (win or draw), and it is up to you to find the move that keeps it. Stockfish judges your move. Several moves may do.")}</p>
      </div></div>
      {drills && (
        <div className="training-progress-metrics">
          <article><span>{L("Positions", "Positions")}</span><strong>{drills.length}</strong></article>
          <article><span>{L("Acquises", "Mastered")}</span><strong>{solid}</strong></article>
          <article><span>{L("À revoir", "To review")}</span><strong>{due}</strong></article>
        </div>
      )}
      {failed && <div className="training-empty"><p>{L("La banque de finales n’a pas pu être chargée. Recharge la page.", "The endgame bank could not be loaded. Reload the page.")}</p></div>}
      {!failed && !drills && <Loader />}
      {drills && (
        <>
          {resume || <button type="button" className="primary-button" disabled={busy} title={L("Séance mixte de finales", "Mixed endgame session")} onClick={() => start(null)}>
            <Shuffle size={16} aria-hidden="true" />{L("Séance mixte", "Mixed session")} · {Math.min(ENDGAME_SESSION_SIZE, drills.length)}
          </button>}
          {/* Families folded at the start: all the main lines are seen at a glance, and a family's random session starts without unfolding it. */}
          {byFamily.map((family) => {
            const expanded = open.has(family.id);
            const mastered = family.drills.filter((drill) => endgameStatus(state, drill.id, now) === "solid").length;
            return (
              <section key={family.id} className={`theme-group${expanded ? " is-open" : ""}`}>
                <div className="theme-group-row">
                  <button type="button" className="theme-group-head" aria-expanded={expanded} onClick={() => toggle(family.id)}>
                    {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                    <span className="theme-group-titles">
                      <strong>{family.label}</strong>
                      <span>{L(`${family.drills.length} positions · ${mastered} acquise(s)`, `${family.drills.length} positions · ${mastered} mastered`)}</span>
                    </span>
                  </button>
                  {/* Icon only, as in the Problems list. */}
                  <button type="button" className="tertiary-button" disabled={busy} title={`${L("Séance aléatoire", "Random session")} · ${family.label.toLowerCase()}`} aria-label={`${L("Séance aléatoire", "Random session")} · ${family.label.toLowerCase()}`} onClick={() => start(family.id)}><Shuffle size={16} aria-hidden="true" /></button>
                </div>
                {expanded && (
                  <div className="theme-group-body">
                    <p className="theme-group-idea">{family.intro}</p>
                    <div className="training-queue">
                      {family.drills.map((drill) => (
                        <article key={drill.id} className="training-queue-item">
                          <div>
                            <strong>{drill.title}</strong>
                            <span>{ENDGAME_GOAL_LABELS[drill.goal]} · {L("niveau", "level")} {drill.level} · {STATUS_LABELS[endgameStatus(state, drill.id, now)]}</span>
                          </div>
                          <button type="button" className="tertiary-button" disabled={busy} title={`${L("Jouer", "Play")} · ${drill.title}`} aria-label={`${L("Jouer", "Play")} · ${drill.title}`} onClick={() => startDrill(drill)}><Play size={16} aria-hidden="true" /></button>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
