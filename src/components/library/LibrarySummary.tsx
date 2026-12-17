import { ScanSearch } from 'lucide-react';
import type { LibraryGame } from '../../lib/library';
import { dayLabel, outcomeLabel, recordLetters, recordOf, type GameSummary, type Record3 } from '../../lib/gameSummary';
import { L } from '../../lib/hints/core';
import { useI18n } from '../../hooks/useI18n';
import { formatCount } from '../../lib/numbers';

export const recordText = ({ win, loss, draw }: Record3) => {
  const letter = recordLetters();
  return `${win} ${letter.win} · ${loss} ${letter.loss} · ${draw} ${letter.draw}`;
};

/** Header banner: overall record, recent form and, while games wait for analysis, how many are done. */
export default function LibrarySummary({
  games,
  playedGames,
  recentForm,
  analyzedCount,
  summaryOf,
  pendingCount,
  analysisBusy,
  onAnalyzeAll,
}: {
  games: LibraryGame[];
  /** Games in which the tracked player played. */
  playedGames: LibraryGame[];
  recentForm: LibraryGame[];
  analyzedCount: number;
  summaryOf: (game: LibraryGame) => GameSummary;
  /** Games not analysed yet. */
  pendingCount: number;
  analysisBusy: boolean;
  /** Queues every game not analysed yet (same bulk run as the selection). */
  onAnalyzeAll?: () => void;
}) {
  const { language } = useI18n(); // also redraws when the language changes
  const n = (value: number) => formatCount(value, language);
  const letter = recordLetters();
  const overall = recordOf(playedGames.map((game) => summaryOf(game).outcome));
  // Once every game is analysed the count only repeats the “Analysed” filter below.
  if (!playedGames.length && !pendingCount) return null;
  return (
      <div className="library-summary">
        {playedGames.length > 0 && (
          <>
            <div className="library-stat">
              <span className="library-stat-label">{L('Bilan', 'Record')}</span>
              <strong className="library-record" aria-label={L(`${overall.win} victoire(s), ${overall.loss} défaite(s), ${overall.draw} nulle(s)`, `${overall.win} win(s), ${overall.loss} loss(es), ${overall.draw} draw(s)`)}>
                <b className="is-win">{n(overall.win)} {letter.win}</b><b className="is-loss">{n(overall.loss)} {letter.loss}</b><b>{n(overall.draw)} {letter.draw}</b>
              </strong>
              <div className="library-record-bar" aria-hidden="true">
                <i className="is-win" style={{ flexGrow: overall.win }} /><i style={{ flexGrow: overall.draw }} /><i className="is-loss" style={{ flexGrow: overall.loss }} />
              </div>
            </div>
            <div className="library-stat">
              <span className="library-stat-label">{L('Forme', 'Form')}<span className="library-stat-sub"> · {L(recentForm.length === 1 ? 'dernière partie' : `${recentForm.length} dernières`, recentForm.length === 1 ? 'last game' : `last ${recentForm.length}`)}</span></span>
              <div className="library-form" role="img" aria-label={L(recentForm.length === 1 ? 'Sur ta dernière partie : ' : `Sur les ${recentForm.length} dernières parties : `, recentForm.length === 1 ? 'Over your last game: ' : `Over the last ${recentForm.length} games: `) + recordText(recordOf(recentForm.map((game) => summaryOf(game).outcome)))}>
                {recentForm.map((game) => <i key={game.id} className={`is-${summaryOf(game).outcome}`} title={`${outcomeLabel(summaryOf(game).outcome)} · ${summaryOf(game).opponent} · ${dayLabel(game.date, true)}`} />)}
              </div>
            </div>
          </>
        )}
        {pendingCount > 0 && <div className="library-stat is-analyzed">
          <span className="library-stat-label">{L('Analysées', 'Analysed')}</span>
          <strong className="library-record"><b>{n(analyzedCount)}</b><small>{L('sur', 'of')} {n(games.length)}</small></strong>
          <div className="library-record-bar" aria-hidden="true">
            <i className="is-accent" style={{ flexGrow: analyzedCount }} /><i style={{ flexGrow: games.length - analyzedCount }} />
          </div>
          {onAnalyzeAll && (
            <button type="button" className="library-import-button library-analyze-all" onClick={onAnalyzeAll} disabled={analysisBusy}>
              <ScanSearch size={16} aria-hidden="true" />{pendingCount === 1 ? L('Analyser la partie', 'Analyse the game') : pendingCount > 999 ? L('Tout analyser', 'Analyse all') : L(`Analyser les ${pendingCount}`, `Analyse all ${pendingCount}`)}
            </button>
          )}
        </div>}
      </div>
  );
}
