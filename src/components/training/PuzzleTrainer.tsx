import { useEffect, useMemo, useState, type ReactNode } from "react";
import WorkshopHeading from "./WorkshopHeading";
import QueueRowOpen from "./QueueRowOpen";
import { ThemePicture } from "./ThemePicture";
import { MEDAL_MIN_PUZZLES, medalAbove, MEDALS, medalName, medalProgress } from "../../lib/themeRatings";
import { useShownMedals } from "../../hooks/useShownMedals";
import SearchField from "../SearchField";
import { Loader } from "../Loader";
import TimedPuzzles from "./TimedPuzzles";
import { L } from "../../lib/hints/core";
import { puzzleIdea, TACTIC_THEMES, type TacticThemeId } from "../../lib/tacticThemes";
import type { ReviewMove } from "../../lib/types";
import { loadTimedState } from "../../lib/puzzleModes";
import { loadThreatReading, missedSignals } from "../../lib/threatReading";
import { duePuzzleCount, loadPuzzles, loadPuzzleState, pickPuzzles, puzzleToMove, withinMedals, type Puzzle } from "../../lib/puzzles";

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
  /** Launch buttons of the workshop, on a phone only: a large screen has them in the central card. */
  actions?: ReactNode;
};

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const labelOf = (id: TacticThemeId) => TACTIC_THEMES.find((theme) => theme.id === id)?.label ?? id;

/** Offline bank of tactical problems: a personal rating, sessions mixing reviews and new problems, by theme of your choice. */
export default function PuzzleTrainer({ busy, onStart, stage = null, onBack, timed, onTimedChange, actions }: Props) {
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState(loadPuzzleState);
  const shownMedal = useShownMedals();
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
  const due = duePuzzleCount(state, Date.now(), puzzles ?? []);
  const solved = state.log.filter((entry) => entry.ok).length;

  function start(theme: TacticThemeId) {
    if (!puzzles) return;
    const fresh = loadPuzzleState();
    setState(fresh);
    const moves = pickPuzzles(puzzles, fresh, { theme, missed: missedSignals(loadThreatReading().log) }).flatMap((puzzle) => puzzleToMove(puzzle) ?? []);
    if (moves.length) onStart(moves, labelOf(theme));
  }

  const query = plain(search.trim());
  const themes = TACTIC_THEMES.filter((theme) => counts.has(theme.id) && (!query || plain(theme.label).includes(query) || plain(puzzleIdea(theme.id)).includes(query)));

  if (timed && puzzles) {
    return <TimedPuzzles puzzles={withinMedals(puzzles, state.themes)} rating={state.rating} best={timedBest} stage={stage} onBack={onBack} onExit={() => onTimedChange(false)} />;
  }

  return (
    <div className="theme-exercises">
      {/* Phone: the cards first, what the workshop is and its list under them. */}
      {!failed && !query && actions}
      <WorkshopHeading title={L("Problèmes tactiques", "Tactical puzzles")} started={state.log.length > 0}
        intro={L("Des positions types, hors ligne, à jouer sans moteur : trouve le meilleur coup, puis la suite. Ton classement monte à chaque problème réussi du premier coup et sans indice ; avec un seul indice, il baisse deux fois moins qu’après un échec.", "Typical positions, offline, to play without an engine: find the best move, then the follow-up. Your rating goes up with each puzzle solved first time and without a hint; with a single hint, it drops half as much as after a failure.")}
        metrics={[[L("Classement", "Rating"), state.rating], [L("Réussis", "Solved"), solved], [L("Joués", "Played"), state.log.length], [L("À revoir", "To review"), due]]} />
      {puzzles && <SearchField className="opening-search" value={search} onChange={setSearch} label={L("Chercher un thème", "Search a theme")} placeholder={L("Chercher un thème…", "Search a theme…")} clearLabel={L("Effacer la recherche", "Clear the search")} />}
      {failed && <div className="training-empty"><p>{L("La banque de problèmes n’a pas pu être chargée. Recharge la page.", "The puzzle bank could not be loaded. Reload the page.")}</p></div>}
      {!failed && !puzzles && <Loader />}
      {puzzles && (
        <>
          <div className="training-queue">
            {themes.map(({ id, label }) => {
              const rated = state.themes[id];
              const held = rated?.medal ?? null;
              // A medal earned waits for the end of its session: neither it nor what follows shows yet.
              const medal = shownMedal(id, held);
              const next = medal === held ? medalAbove(held) : null;
              return (
                <article key={id} className="training-queue-item theme-row">
                  <ThemePicture id={id} medal={medal} />
                  <QueueRowOpen label={`${L("Séance aléatoire", "Random session")} · ${label}`} disabled={busy} onClick={() => start(id)}>
                    <strong>{label}</strong>
                    <span>{puzzleIdea(id).replace(/ (?=[:;?!])/g, "\u00a0")}</span>
                  </QueueRowOpen>
                  {rated && (rated.played >= MEDAL_MIN_PUZZLES || medal) && <strong className="theme-row-elo">{rated.rating}</strong>}
                  {rated && <p className="theme-row-level">
                    {medal && <span>{medalName(medal)}</span>}
                    {/* What the next medal still asks for: its Elo first, then its number of puzzles. */}
                    {next && <>
                      <span className="theme-row-bar" aria-hidden="true"><i style={{ width: `${Math.round(medalProgress(rated) * 100)}%` }} /></span>
                      <span>{medalName(next.id)}{L(" : ", ": ")}{rated.rating < next.from ? `Elo ${next.from}` : `${rated.played} / ${next.puzzles}`}</span>
                    </>}
                  </p>}
                </article>
              );
            })}
            {query && !themes.length && <p className="training-footnote">{L("Aucun thème de ce nom.", "No theme with that name.")}</p>}
          </div>
        </>
      )}
      <p className="training-footnote">{L("Chaque thème a son Elo et ses médailles, qui se gagnent une par une et restent acquises. Chacune demande un nombre de problèmes joués dans le thème et un Elo : ", "Each theme has its own Elo and medals, earned one at a time and kept. Each asks for a number of puzzles played in the theme and an Elo: ")}{MEDALS.map((step) => `${medalName(step.id).toLowerCase()} ${step.puzzles}${step.from ? L(` et ${step.from}`, ` and ${step.from}`) : ""}`).join(", ")}. {L("Les solutions s’allongent avec les médailles : un coup de plus à chacune dans les thèmes de mat, à partir du mat en 1 ; ailleurs 2 coups, puis 3 au bronze, 4 à l’or et plus au diamant.", "Solutions get longer with the medals: one more move at each in the mate themes, from mate in 1; elsewhere 2 moves, then 3 at bronze, 4 at gold and more at diamond.")}</p>
      <p className="training-footnote">{L("Problèmes issus de la base ouverte de Lichess (CC0). Le classement est un repère personnel sur leur échelle, pas un classement de parties.", "Puzzles from the open Lichess database (CC0). The rating is a personal marker on their scale, not a game rating.")}</p>

    </div>
  );
}
