import ConfirmDialog from '../ConfirmDialog';
import { useI18n } from '../../hooks/useI18n';
import { L } from '../../lib/hints/core';
import { estimateSeriesMs } from '../../lib/analysisSpeed';
import { formatCount } from '../../lib/numbers';
import type { LibraryGame } from '../../lib/library';

/** “about 25 min”, “about 1 h 20”: rounded, since it is an estimate. */
function approxDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return L(`environ ${minutes} min`, `about ${minutes} min`);
  const rounded = minutes < 180 ? Math.round(minutes / 5) * 5 : Math.round(minutes / 30) * 30;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  const text = rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
  return L(`environ ${text}`, `about ${text}`);
}

/** Asked before a long series: the analysis runs on this device, one game after the other. */
export default function BulkAnalysisConfirm({ games, depth, onConfirm, onCancel }: { games: LibraryGame[]; depth: number; onConfirm: () => void; onCancel: () => void }) {
  const { language } = useI18n();
  const count = formatCount(games.length, language);
  const estimate = estimateSeriesMs(games, depth);
  return (
    <ConfirmDialog
      title={L(`Analyser ${count} parties ?`, `Analyse ${count} games?`)}
      confirmLabel={L("Lancer l'analyse", 'Start the analysis')}
      confirmClassName="primary-button"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>
        {L("Stockfish travaille sur cet appareil, une partie après l'autre.", 'Stockfish works on this device, one game after the other.')}{' '}
        {estimate !== null
          ? L(`Durée estimée : ${approxDuration(estimate)}.`, `Estimated time: ${approxDuration(estimate)}.`)
          : L('Cela peut durer longtemps.', 'This can take a long time.')}
      </p>
      <p>{L("Branchez l'appareil si possible : le calcul consomme de la batterie.", 'Plug the device in if you can: the calculation uses battery.')}</p>
      <p>{L('Vous pouvez arrêter à tout moment : les parties déjà analysées sont conservées.', 'You can stop at any time: games already analysed are kept.')}</p>
    </ConfirmDialog>
  );
}
