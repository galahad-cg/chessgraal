import { useEffect, useMemo, useState, type ReactNode } from "react";
import WorkshopHeading from "./WorkshopHeading";
import { Shuffle } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import ThemeMedal from "./ThemeMedal";
import { MEDAL_MIN_PUZZLES, MEDALS, medalName } from "../../lib/themeRatings";
import SearchField from "../SearchField";
import { Loader } from "../Loader";
import TimedPuzzles from "./TimedPuzzles";
import { L } from "../../lib/hints/core";
import { puzzleIdea, TACTIC_THEMES, type TacticThemeId } from "../../lib/tacticThemes";
import type { ReviewMove } from "../../lib/types";
import { loadTimedState } from "../../lib/puzzleModes";
import { loadThreatReading, missedSignals } from "../../lib/threatReading";
import { duePuzzleCount, loadPuzzles, loadPuzzleState, pickPuzzles, puzzleToMove, themeResults, PUZZLE_SESSION_SIZE, type Puzzle } from "../../lib/puzzles";

type Props = {
  /** A session is in progress: another cannot be started. */
  busy: boolean;
  /** `name`: the theme picked, shown as the session's title. */
  onStart: (moves: ReviewMove[], name?: string) => void;
  /** Location of the tab's board, lent to the time trial. */
  stage?: HTMLElement | null;
  onBack?: (back: { label: string; go: () => void } | null) => void;
  /** Time trial in progress (started from the home page): it takes up the board and this panel. */
  timed: boolean;
  onTimedChange: (running: boolean) => void;
  /** Problem of the day and Time trial: on mobile, only this panel is visible, the Workshops home is not. */
  shortcuts?: ReactNode;
  /** Takes the place of “Mixed session”: the paused session, or nothing on a large screen (the central card launches there). */
  resume?: ReactNode;
};

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const labelOf = (id: TacticThemeId) => TACTIC_THEMES.find((theme) => theme.id === id)?.label ?? id;

/** Offline bank of tactical problems: a personal rating, sessions mixing reviews and new problems, by theme of your choice. */
export default function PuzzleTrainer({ busy, onStart, stage = null, onBack, timed, onTimedChange, shortcuts, resume }: Props) {
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState(loadPuzzleState);
  // The tab stays mounted during the session: the tracking is read again at the end, otherwise the next session draws the same problems again.
  useEffect(() => { if (!busy) setState(loadPuzzleState()); }, [busy]);
  useEffect(() => {
    let cancelled = false;
    loadPuzzles().then((list) => { if (!cancelled) setPuzzles(list); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);

  // The time trial starts from the Training home page: the parent screen says whether it is in progress.
  const [timedBest, setTimedBest] = useState(() => loadTimedState().best);
  useEffect(() => { if (!timed) setTimedBest(loadTimedState().best); }, [timed]);
  const counts = useMemo(() => {
    const byTheme = new Map<TacticThemeId, number>();
    for (const puzzle of puzzles ?? []) byTheme.set(puzzle.theme, (byTheme.get(puzzle.theme) ?? 0) + 1);
    return byTheme;
  }, [puzzles]);
  const weakest = useMemo(() => themeResults(state.log)[0] ?? null, [state]);
  const due = duePuzzleCount(state, Date.now(), puzzles ?? []);
  const solved = state.log.filter((entry) => entry.ok).length;

  function start(theme: TacticThemeId | null) {
    if (!puzzles) return;
    const fresh = loadPuzzleState();
    setState(fresh);
    const moves = pickPuzzles(puzzles, fresh, { theme, missed: missedSignals(loadThreatReading().log) }).flatMap((puzzle) => puzzleToMove(puzzle) ?? []);
    if (moves.length) onStart(moves, theme ? labelOf(theme) : undefined);
  }

  const query = plain(search.trim());
  const themes = TACTIC_THEMES.filter((theme) => counts.has(theme.id) && (!query || plain(theme.label).includes(query) || plain(puzzleIdea(theme.id)).includes(query)));

  if (timed && puzzles) {
    return <TimedPuzzles puzzles={puzzles} rating={state.rating} best={timedBest} stage={stage} onBack={onBack} onExit={() => onTimedChange(false)} />;
  }

  return (
    <div className="theme-exercises">
      <WorkshopHeading title={L("Problèmes tactiques", "Tactical puzzles")} started={state.log.length > 0}
        intro={L("Des positions types, hors ligne, à jouer sans moteur : trouve le meilleur coup, puis la suite. Ton classement évolue à chaque problème réussi du premier coup, sans solution ni indice avancé.", "Typical positions, offline, to play without an engine: find the best move, then the follow-up. Your rating changes with each puzzle solved first time, without the solution or an advanced hint.")}
        metrics={[[L("Classement", "Rating"), state.rating], [L("Réussis", "Solved"), solved], [L("Joués", "Played"), state.log.length], [L("À revoir", "To review"), due]]} />
      {puzzles && <SearchField className="opening-search" value={search} onChange={setSearch} label={L("Chercher un thème", "Search a theme")} placeholder={L("Chercher un thème…", "Search a theme…")} clearLabel={L("Effacer la recherche", "Clear the search")} />}
      {failed && <div className="training-empty"><p>{L("La banque de problèmes n’a pas pu être chargée. Recharge la page.", "The puzzle bank could not be loaded. Reload the page.")}</p></div>}
      {!failed && !puzzles && <Loader />}
      {puzzles && (
        <>
          {!query && resume}
          {!query && !resume && <button type="button" className="primary-button" disabled={busy} title={L("Séance mixte de problèmes", "Mixed puzzle session")} onClick={() => start(null)}>
            <Shuffle size={16} aria-hidden="true" />{L("Séance mixte", "Mixed session")} · {PUZZLE_SESSION_SIZE}
          </button>}
          {!query && shortcuts && <div className="training-focus-sessions">{shortcuts}</div>}
          {!query && weakest && weakest.rate < 0.6 && (
            <p className="training-footnote">{L("Point faible : ", "Weakness: ")}{labelOf(weakest.theme).toLowerCase()} ({Math.round(weakest.rate * 100)} % {L(`réussis du premier coup sur ${weakest.played}`, `solved first time out of ${weakest.played}`)}).</p>
          )}
          <div className="training-queue">
            {themes.map(({ id, label }) => {
              const rated = state.themes[id];
              const medal = rated?.medal ?? null;
              return (
                <article key={id} className="training-queue-item theme-row">
                  <ThemeMedal theme={id} medal={medal} />
                  <QueueRowOpen label={`${L("Séance aléatoire", "Random session")} · ${label}`} disabled={busy} onClick={() => start(id)}>
                    <strong>{label}</strong>
                    <span>{puzzleIdea(id)}</span>
                  </QueueRowOpen>
                  {rated && <p className="theme-row-level">{rated.played >= MEDAL_MIN_PUZZLES || medal
                    ? <><strong>{rated.rating}</strong><span>{medal && medalName(medal)}</span></>
                    : <><strong>{rated.played} / {MEDAL_MIN_PUZZLES}</strong><span>{L("à découvrir", "to discover")}</span></>}</p>}
                </article>
              );
            })}
            {query && !themes.length && <p className="training-footnote">{L("Aucun thème de ce nom.", "No theme with that name.")}</p>}
          </div>
        </>
      )}
      <p className="training-footnote">{L(`Chaque thème a son Elo. Sa médaille arrive après ${MEDAL_MIN_PUZZLES} problèmes et reste acquise : `, `Each theme has its own Elo. Its medal comes after ${MEDAL_MIN_PUZZLES} puzzles and is kept: `)}{MEDALS.filter((step) => step.from).map((step) => `${medalName(step.id).toLowerCase()} ${step.from}`).join(", ")}.</p>
      <p className="training-footnote">{L("Problèmes issus de la base ouverte de Lichess (CC0). Le classement est un repère personnel sur leur échelle, pas un classement de parties.", "Puzzles from the open Lichess database (CC0). The rating is a personal marker on their scale, not a game rating.")}</p>

    </div>
  );
}
