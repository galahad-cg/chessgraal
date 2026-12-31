import { useEffect, useMemo, useState, type ReactNode } from "react";
import WorkshopHeading from "./WorkshopHeading";
import MasteryHeading from "./MasteryHeading";
import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import { ThemePicture } from "./ThemePicture";
import { GameThumb, GameThumbSprite } from "../board/GameThumb";
import { Loader } from "../Loader";
import { L } from "../../lib/hints/core";
import { tr } from "../../i18n";
import type { ReviewMove } from "../../lib/types";
import {
  ENDGAME_FAMILIES,
  ENDGAME_GOAL_LABELS,
  ENDGAME_SESSION_SIZE,
  dueEndgameCount,
  ENDGAME_DRAW_MOVES,
  endgameStatus,
  endgameLearned,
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
  /** `name`: the family picked, shown as the session's title. */
  onStart: (moves: ReviewMove[], name?: string) => void;
  /** Launch buttons of the workshop, on a phone only: a large screen has them in the central card. */
  actions?: ReactNode;
};

const STATUS_LABELS: Record<EndgameStatus, string> = {
  get new() { return L("Nouvelle", "New"); },
  get due() { return L("À revoir", "To review"); },
  get solid() { return L("Apprise", "Learned"); },
};

/** Fundamental endgames: theory positions judged by the engine, with spaced reviews, by family of your choice. */
export default function EndgameTrainer({ busy, onStart, actions }: Props) {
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
  const learned = drills ? drills.filter((drill) => endgameLearned(state, drill.id)).length : 0;
  const byFamily = useMemo(
    () => ENDGAME_FAMILIES.map((family) => ({ ...family, drills: (drills ?? []).filter((drill) => drill.family === family.id) })).filter((family) => family.drills.length),
    [drills],
  );

  const [open, setOpen] = useSessionState<Set<EndgameFamily>>("endgame-families-open", new Set());
  const toggle = (id: EndgameFamily) => setOpen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });

  function start(family: EndgameFamily, name: string) {
    if (!drills) return;
    const fresh = loadEndgameState();
    setState(fresh);
    const moves = pickEndgames(drills, fresh, { family }).flatMap((drill) => endgameToMove(drill) ?? []);
    if (moves.length) onStart(moves, name);
  }

  function startDrill(drill: EndgameDrill) {
    const move = endgameToMove(drill);
    if (move) onStart([move]);
  }

  return (
    <div className="theme-exercises">
      <GameThumbSprite />
      {/* Phone: the cards first, what the workshop is and its list under them. */}
      {!failed && actions}
      <WorkshopHeading title={L("Finales fondamentales", "Fundamental endgames")} started={state.log.length > 0}
        intro={L(`Des positions de théorie à jouer jusqu’au bout : gagner jusqu’au mat, ou tenir la nulle ${ENDGAME_DRAW_MOVES} coups. Stockfish défend et juge chacun de tes coups. Plusieurs coups peuvent convenir.`, `Theory positions to play out to the end: win all the way to mate, or hold the draw for ${ENDGAME_DRAW_MOVES} moves. Stockfish defends and judges each of your moves. Several moves may do.`)}>
        {drills ? <MasteryHeading kind="endgames" learned={learned} total={drills.length} due={due}
          label={L(`${learned} finale(s) apprise(s) sur ${drills.length}`, `${learned} of ${drills.length} endgames learned`)} /> : <></>}
      </WorkshopHeading>
      {failed && <div className="training-empty"><p>{L("La banque de finales n’a pas pu être chargée. Recharge la page.", "The endgame bank could not be loaded. Reload the page.")}</p></div>}
      {!failed && !drills && <Loader />}
      {drills && (
        <>
          {/* Families folded at the start: all the main lines are seen at a glance. Same header and same body as a theme of the player's own mistakes. */}
          {byFamily.map((family) => {
            const expanded = open.has(family.id);
            const familyLearned = family.drills.filter((drill) => endgameLearned(state, drill.id)).length;
            return (
              <section key={family.id} className={`theme-group${expanded ? " is-open" : ""}`}>
                <button type="button" className="theme-group-head has-chevron" aria-expanded={expanded} onClick={() => toggle(family.id)}>
                  <ThemePicture id={family.id} />
                  <span className="theme-group-titles">
                    <strong>{family.label}</strong>
                    <span>{L(`${familyLearned} apprise(s) sur ${family.drills.length}`, `${familyLearned} of ${family.drills.length} learned`)}</span>
                  </span>
                  {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                </button>
                {expanded && (
                  <div className="theme-group-body">
                    <p className="theme-group-idea">{family.intro}</p>
                    <button type="button" className="secondary-button" disabled={busy} title={`${L("Séance aléatoire", "Random session")} · ${family.label.toLowerCase()}`} onClick={() => start(family.id, family.label)}>
                      <Play size={16} aria-hidden="true" />{tr("thx.session", { count: Math.min(ENDGAME_SESSION_SIZE, family.drills.length) })}
                    </button>
                    <div className="training-queue">
                      {family.drills.map((drill) => (
                        <article key={drill.id} className="training-queue-item">
                          {/* The starting position, seen from the side to move: the one the user plays. */}
                          <GameThumb id={`endgame:${drill.id}`} fen={drill.fen} flipped={drill.fen.split(" ")[1] === "b"} />
                          <QueueRowOpen label={`${L("Jouer", "Play")} · ${drill.title}`} disabled={busy} onClick={() => startDrill(drill)}>
                            <strong>{drill.title}</strong>
                            <span>{ENDGAME_GOAL_LABELS[drill.goal]} · {L("niveau", "level")} {drill.level} · {STATUS_LABELS[endgameStatus(state, drill.id, now)]}</span>
                          </QueueRowOpen>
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
