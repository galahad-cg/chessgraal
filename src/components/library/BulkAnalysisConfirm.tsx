import { useEffect, useState } from 'react';
import ConfirmDialog from '../ConfirmDialog';
import { useI18n } from '../../hooks/useI18n';
import { L } from '../../lib/hints/core';
import { estimateSeriesMs } from '../../lib/analysisSpeed';
import { canReadPower, needsPowerAdvice } from '../../lib/powerState';
import { formatApproxDuration, formatCount } from '../../lib/numbers';
import type { LibraryGame } from '../../lib/library';

/** Asked before a long series: the analysis runs on this device, one game after the other. */
export default function BulkAnalysisConfirm({ games, depth, onConfirm, onCancel }: { games: LibraryGame[]; depth: number; onConfirm: () => void; onCancel: () => void }) {
  const { language } = useI18n();
  const count = formatCount(games.length, language);
  const estimate = estimateSeriesMs(games, depth);
  // Said unless the device reports it is charging (a desktop PC always does); shown at once when nothing can be known.
  const [plugAdvice, setPlugAdvice] = useState<boolean | null>(() => (canReadPower() ? null : true));
  useEffect(() => { void needsPowerAdvice().then(setPlugAdvice); }, []);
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
          ? L(`Durée estimée : ${formatApproxDuration(estimate, language)}.`, `Estimated time: ${formatApproxDuration(estimate, language)}.`)
          : L('Cela peut durer longtemps.', 'This can take a long time.')}
      </p>
      {plugAdvice && <p>{L("Branchez l'appareil si possible : le calcul consomme de la batterie.", 'Plug the device in if you can: the calculation uses battery.')}</p>}
      <p>{L('Vous pouvez arrêter à tout moment : les parties déjà analysées sont conservées.', 'You can stop at any time: games already analysed are kept.')}</p>
    </ConfirmDialog>
  );
}
