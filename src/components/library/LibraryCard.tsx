import { memo, useEffect, useRef } from 'react';
import { Check, ChevronRight, MousePointer2, Pointer, Sparkles } from 'lucide-react';

import type { LibraryGame } from '../../lib/library';
import { dayLabel, outcomeLabel, recordLetters, type GameSummary, type Outcome } from '../../lib/gameSummary';
import { L } from '../../lib/hints/core';
import { useI18n } from '../../hooks/useI18n';

const outcomeMark = (outcome: Outcome): string => { const letter = recordLetters(); return outcome === 'win' ? letter.win : outcome === 'loss' ? letter.loss : outcome === 'draw' ? letter.draw : outcome === 'open' ? '…' : ''; };
/** Progress passed to the cards that are not being analysed (constant: the memoised card is not redone). */
export const NO_PROGRESS = { done: 0, total: 0 };
/** Long press: delay before selection, and movement (px) beyond which the gesture is a scroll. */
const LONG_PRESS_MS = 450;
const PRESS_SLOP = 10;

export type LibraryCardProps = {
  game: LibraryGame;
  summary: GameSummary;
  analyzed: boolean;
  isAnalyzing: boolean;
  isNewGame: boolean;
  accuracy: number | null;
  selected: boolean;
  fullDate: boolean;
  analysisBusy: boolean;
  /** Analysis progress, filled in only for the game being analysed. */
  progress: { done: number; total: number };
  /** Number of personal notes on the game. */
  notes: number;
  onAnalyze: (game: LibraryGame) => void;
  /** A selection is in progress: touching the card or « Analyser » (de)selects it instead of opening the game, so that a stray click does not start an analysis. */
  selecting: boolean;
  onToggle: (gameId: string) => void;
  /** Card that the analysis banner has just brought the user back to: highlighted for a few seconds. */
  focused?: boolean;
  /** Teaching animation on the card (first analysed game): a finger taps it on a touch screen, a cursor clicks it otherwise. */
  hint?: 'touch' | 'mouse' | null;
};

/** A game card. Memoised: a list of several hundred games is not redone at every render of the panel. */
export const LibraryCard = memo(function LibraryCard({ game, summary, analyzed, isAnalyzing, isNewGame, accuracy, selected, fullDate, analysisBusy, progress, notes, selecting, onAnalyze, onToggle, focused = false, hint = null }: LibraryCardProps) {
  useI18n(); // memoised card: it must redraw when the language changes
  const white = game.white || L('Blancs', 'White');
  const black = game.black || L('Noirs', 'Black');
  const toggleLabel = selected ? L('Désélectionner', 'Deselect') : L('Sélectionner', 'Select');
  const toggleShort = selected ? L('Retirer', 'Remove') : toggleLabel;
  const open = () => (selecting ? onToggle(game.id) : onAnalyze(game));
  const versus = L(`${game.white} contre ${game.black}`, `${game.white} vs ${game.black}`);
  // Long press with a finger: (de)selects the card, as in a gallery; the « click » that follows the release is ignored.
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const endPress = () => { if (press.current) window.clearTimeout(press.current.timer); };
  useEffect(() => endPress, []);
  return (
    <article
      data-game-id={game.id}
      className={`library-card is-${summary.outcome} ${selected ? 'is-selected' : ''} ${isAnalyzing ? 'is-running' : ''}${focused ? ' is-focused' : ''}${hint ? ' is-hint' : ''}`}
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
      <div className="library-card-head">
        <span className="library-mark" role="img" aria-label={outcomeLabel(summary.outcome)} title={outcomeLabel(summary.outcome)}>
          {summary.outcome === 'finished' ? game.result : outcomeMark(summary.outcome)}
        </span>
        <span className="library-chip">{outcomeLabel(summary.outcome)}</span>
        <span className="library-card-date">{dayLabel(game.date, fullDate)}</span>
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
      </div>
      <div className="library-opponent">
        <div className="library-opponent-name">
          {summary.side ? (
            <>
              <i className={`library-side is-${summary.side}`} role="img" aria-label={summary.side === 'w' ? L('Tu jouais les Blancs', 'You played White') : L('Tu jouais les Noirs', 'You played Black')} title={summary.side === 'w' ? L('Tu jouais les Blancs', 'You played White') : L('Tu jouais les Noirs', 'You played Black')} />
              <strong>{summary.opponent || (summary.side === 'w' ? L('Noirs', 'Black') : L('Blancs', 'White'))}</strong>
            </>
          ) : (
            <strong>{white} – {black}</strong>
          )}
          {isNewGame && <span className="library-new" title={L('Analysée, pas encore ouverte dans le Bilan', 'Analysed, not yet opened in the Review')}>{L('Nouvelle', 'New')}</span>}
        </div>
        {summary.ending && <span className="library-row-details">{summary.ending}</span>}
      </div>
      <div className="library-card-foot">
        <div className="library-chips">
          {summary.opponentElo ? <span className="library-chip" title={L("Elo de l'adversaire", "Opponent's Elo")}>{summary.opponentElo}</span> : null}
          {summary.cadence ? <span className="library-chip">{summary.cadence}</span> : null}
          {summary.moves ? <span className="library-chip">{summary.moves} {L('coups', 'moves')}</span> : null}
          {notes ? <span className="library-chip is-noted" title={L('Tes notes sur cette partie', 'Your notes on this game')}>✎ {notes} {notes > 1 ? L('notes', 'notes') : L('note', 'note')}</span> : null}
        </div>
        {accuracy !== null && (
          <span className="library-accuracy" role="img" aria-label={L(`Précision : ${accuracy} %`, `Accuracy: ${accuracy}%`)} title={L(`Précision : ${accuracy} %`, `Accuracy: ${accuracy}%`)}>
            <b>{accuracy} %</b><small>{L('précision', 'accuracy')}</small>
          </span>
        )}
        <button
          type="button"
          className={`library-open ${analyzed ? 'is-open' : ''}`}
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
            <><span className="button-spinner" aria-hidden="true" />{progress.total > 0 ? `${Math.floor((progress.done / progress.total) * 100)} %` : L('Analyse…', 'Analysing…')}</>
          ) : selecting ? (
            <><Check size={13} aria-hidden="true" />{toggleShort}</>
          ) : analyzed ? (
            <ChevronRight size={16} aria-hidden="true" />
          ) : (
            <><Sparkles size={13} aria-hidden="true" />{L('Analyser', 'Analyse')}</>

          )}
        </button>
      </div>
      {hint && <span className={`library-hint is-${hint}`} aria-hidden="true"><i />{hint === 'touch' ? <Pointer size={28} /> : <MousePointer2 size={26} />}</span>}
      {isAnalyzing && progress.total > 0 && <i className="library-row-progress" style={{ width: `${(progress.done / progress.total) * 100}%` }} />}
    </article>
  );
});
