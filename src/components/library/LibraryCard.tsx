import { tr } from "../../i18n";
import { memo, useEffect, useMemo, useRef } from 'react';
import { Check, ChevronRight, ScanSearch, Sparkles, Target } from 'lucide-react';

import type { LibraryGame } from '../../lib/library';
import { dayLabel, outcomeLabel, type GameSummary } from '../../lib/gameSummary';
import { L } from '../../lib/hints/core';
import { useI18n } from '../../hooks/useI18n';
import { GameThumb } from '../board/GameThumb';
import { gameOpening } from '../../lib/gameOpening';
import { openingName, type OpeningTable } from '../../lib/openings';
import type { ReviewMove } from '../../lib/types';

/** Progress passed to the cards that are not being analysed (constant: the memoised card is not redone). */
export const NO_PROGRESS = { done: 0, total: 0 };
/** Long press: delay before selection, and movement (px) beyond which the gesture is a scroll. */
const LONG_PRESS_MS = 450;
const PRESS_SLOP = 10;

export type LibraryCardProps = {
  game: LibraryGame;
  summary: GameSummary;
  analyzed: boolean;
  /** Moves of its analysis, if any: they give the opening without replaying the game. */
  analysedMoves?: ReviewMove[];
  isAnalyzing: boolean;
  isNewGame: boolean;
  accuracy: number | null;
  /** Blunders and mistakes of the tracked player; null while the game is not analysed. */
  errors: { blunders: number; mistakes: number } | null;
  /** Depth of an analysis shallower than the current setting (null otherwise), and the current setting, for the tooltip. */
  shallowDepth: number | null;
  currentDepth: number;
  /** Table of openings, null while it loads. */
  openings: OpeningTable | null;
  selected: boolean;
  fullDate: boolean;
  analysisBusy: boolean;
  /** Analysis progress, filled in only for the game being analysed. */
  progress: { done: number; total: number };
  /** Number of personal notes on the game. */
  notes: number;
  onAnalyze: (game: LibraryGame) => void;
  /** A selection is in progress: touching the card or “Analyser” (de)selects it instead of opening the game, so that a stray click does not start an analysis. */
  selecting: boolean;
  onToggle: (gameId: string) => void;
  /** Card that the analysis banner has just brought the user back to: highlighted for a few seconds. */
  focused?: boolean;
};

/** “2 blunders · 3 mistakes”: Lichess terms (the labels of the Review), a class that did not happen is left out. */
function errorsText({ blunders, mistakes }: { blunders: number; mistakes: number }): string {
  const parts: string[] = [];
  if (blunders) parts.push(`${blunders} ${blunders > 1 ? L('gaffes', 'blunders') : L('gaffe', 'blunder')}`);
  if (mistakes) parts.push(`${mistakes} ${mistakes > 1 ? L('erreurs', 'mistakes') : L('erreur', 'mistake')}`);
  return parts.length ? parts.join(' · ') : L('Ni gaffe ni erreur', 'No blunders or mistakes');
}

/** A game card. Memoised: a list of several hundred games is not redone at every render of the panel. */
export const LibraryCard = memo(function LibraryCard({ game, summary, analyzed, analysedMoves, isAnalyzing, isNewGame, accuracy, errors, shallowDepth, currentDepth, openings, selected, fullDate, analysisBusy, progress, notes, selecting, onAnalyze, onToggle, focused = false }: LibraryCardProps) {
  useI18n(); // memoised card: it must redraw when the language changes
  const white = game.white || L('Blancs', 'White');
  const black = game.black || L('Noirs', 'Black');
  const toggleLabel = selected ? L('Désélectionner', 'Deselect') : L('Sélectionner', 'Select');
  const toggleShort = selected ? L('Retirer', 'Remove') : toggleLabel;
  const open = () => (selecting ? onToggle(game.id) : onAnalyze(game));
  const opening = useMemo(() => (openings ? gameOpening(game.id, game.pgn, openings, analysedMoves) : null), [openings, game.id, game.pgn, analysedMoves]);
  const versus = L(`${game.white} contre ${game.black}`, `${game.white} vs ${game.black}`);
  // Long press with a finger: (de)selects the card, as in a gallery; the “click” that follows the release is ignored.
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const endPress = () => { if (press.current) window.clearTimeout(press.current.timer); };
  useEffect(() => endPress, []);
  return (
    <article
      data-game-id={game.id}
      className={`library-card is-${summary.outcome} ${selected ? 'is-selected' : ''} ${isAnalyzing ? 'is-running' : ''}${analyzed ? '' : ' is-unanalyzed'}${focused ? ' is-focused' : ''}`}
      onPointerDown={(event) => {
        endPress();
        press.current = null;
        if (analysisBusy || event.pointerType === 'mouse' || (event.target as HTMLElement).closest('button, label, input')) return;
        const state = { timer: 0, x: event.clientX, y: event.clientY, fired: false };
        state.timer = window.setTimeout(() => { state.fired = true; onToggle(game.id); }, LONG_PRESS_MS);
        press.current = state;
      }}
      onPointerMove={(event) => { const state = press.current; if (state && !state.fired && Math.hypot(event.clientX - state.x, event.clientY - state.y) > PRESS_SLOP) endPress(); }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      onContextMenu={(event) => { if (press.current?.fired) event.preventDefault(); }}
      onClick={(event) => {
        if (press.current?.fired) { press.current = null; return; }
        if (!analysisBusy && !(event.target as HTMLElement).closest('button, label, input')) open();
      }}
    >
      <GameThumb id={game.id} pgn={game.pgn} flipped={summary.side === 'b'} />
      <label className="library-row-select">
        <input
          type="checkbox"
          className="library-check"
          checked={selected}
          disabled={analysisBusy}
          onChange={() => onToggle(game.id)}
          aria-label={L(`Sélectionner ${game.white} contre ${game.black}`, `Select ${game.white} vs ${game.black}`)}
        />
      </label>
      <div className="library-opponent">
        <div className="library-opponent-name">
          {summary.side ? (
            <>
              <i className={`library-side is-${summary.side}`} role="img" aria-label={summary.side === 'w' ? L('Tu jouais les Blancs', 'You played White') : L('Tu jouais les Noirs', 'You played Black')} title={summary.side === 'w' ? L('Tu jouais les Blancs', 'You played White') : L('Tu jouais les Noirs', 'You played Black')} />
              <strong>{summary.opponent || (summary.side === 'w' ? L('Noirs', 'Black') : L('Blancs', 'White'))}</strong>
              {summary.opponentElo ? <small className="library-elo" title={L("Elo de l'adversaire", "Opponent's Elo")}>{summary.opponentElo}</small> : null}
            </>
          ) : (
            <strong>{white} - {black}</strong>
          )}
          {isNewGame && <Sparkles className="library-new" size={15} role="img" aria-label={L('Nouvelle', 'New')}><title>{L('Nouvelle : analyse prête, pas encore ouverte', 'New: analysis ready, not opened yet')}</title></Sparkles>}
        </div>
        {/* One grey line: the result in words (colour alone would not tell it), then what is worth knowing about the game. */}
        <div className="library-meta">
          <span className="library-meta-result">{outcomeLabel(summary.outcome)}</span>
          <span>{dayLabel(game.date, fullDate)}</span>
          {summary.cadence ? <span className="library-meta-extra">{summary.cadence}</span> : null}
          {summary.moves ? <span className="library-meta-extra">{L(`${summary.moves} coup(s)`, `${summary.moves} move(s)`)}</span> : null}
          {summary.ending ? <span>{summary.ending}</span> : null}
          {shallowDepth !== null ? <span className="is-shallow" title={L(`Analysée à la profondeur ${shallowDepth}, moins que ton réglage actuel (${currentDepth}) : les gaffes peuvent être moins fiables`, `Analysed at depth ${shallowDepth}, below your current setting (${currentDepth}): blunders may be less reliable`)}>{L('Prof.', 'Depth')} {shallowDepth}</span> : null}
          {notes ? <span className="is-noted" title={L('Tes notes sur cette partie', 'Your notes on this game')}>✎ {notes} {notes > 1 ? L('notes', 'notes') : L('note', 'note')}</span> : null}
        </div>
      </div>
      {/* Desktop only (the phone has no room): the opening played, then how many blunders and mistakes the player made in it. */}
      <div className="library-middle">
        {opening ? <span className="library-opening" title={`${opening.eco} ${openingName(opening.name)}`}>{openingName(opening.name)}</span> : null}
        {errors ? <span className="library-errors">{errorsText(errors)}</span> : null}
      </div>
      {accuracy !== null && (
        <span className="library-accuracy" role="img" aria-label={L(`Précision : ${accuracy} %`, `Accuracy: ${accuracy}%`)} title={L(`Précision : ${accuracy} %`, `Accuracy: ${accuracy}%`)}>
          <Target size={14} aria-hidden="true" /><b>{tr("fmt.percent", { value: accuracy })}</b>
        </span>
      )}
      <button
        type="button"
        className={`library-open ${analyzed && !selecting && !isAnalyzing ? 'is-open' : ''}${analyzed && selecting && !isAnalyzing ? ' is-toggle' : ''}`}
        onClick={open}
        disabled={analysisBusy}
        title={selecting && !isAnalyzing ? toggleLabel : analyzed ? L("Ouvrir l'analyse", 'Open the analysis') : L('Analyser la partie', 'Analyse the game')}
        aria-label={
          isAnalyzing
            ? L(`Analyse de ${versus} en cours`, `Analysis of ${versus} in progress`)
            : selecting
              ? `${toggleLabel} ${versus}`
              : analyzed
              ? L(`Ouvrir l'analyse de ${versus}`, `Open the analysis of ${versus}`)
              : L(`Analyser ${versus}`, `Analyse ${versus}`)
        }
      >
        {isAnalyzing ? (
          <><span className="button-spinner" aria-hidden="true" />{progress.total > 0 ? tr("fmt.percent", { value: Math.floor((progress.done / progress.total) * 100) }) : L('Analyse…', 'Analysing…')}</>
        ) : selecting ? (
          <><Check size={13} aria-hidden="true" /><span className="library-open-label">{toggleShort}</span></>
        ) : analyzed ? (
          <ChevronRight size={16} aria-hidden="true" />
        ) : (
          <><ScanSearch size={13} aria-hidden="true" />{L('Analyser', 'Analyse')}</>

        )}
      </button>
    </article>
  );
});
