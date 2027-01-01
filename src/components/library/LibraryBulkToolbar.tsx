import { ScanSearch, Trash2 } from 'lucide-react';

import type { LibraryGame } from '../../lib/library';
import { L } from '../../lib/hints/core';
import { useI18n } from '../../hooks/useI18n';
import { formatCount } from '../../lib/numbers';

/** Bulk-actions bar: selection, status and error. The progress and “Arrêter” of the running analysis are in the shared `AnalysisDock` banner. */
export default function LibraryBulkToolbar({
  selectedGames,
  analysisBusy,
  showSelection,
  bulkStatus,
  analysisError,
  onClearSelection,
  onAnalyzeSelected,
  onDelete,
}: {
  selectedGames: LibraryGame[];
  analysisBusy: boolean;
  /** False during an analysis: the analysis banner takes the place of the selection actions. */
  showSelection: boolean;
  bulkStatus: string;
  analysisError: string;
  onClearSelection: () => void;
  onAnalyzeSelected: () => void;
  onDelete?: () => void;
}) {
  const { language } = useI18n();
  const count = formatCount(selectedGames.length, language);
  return (
    // Zero-height anchor: the bar floats above the top of the list instead of pushing it down.
    <div className="library-bulk-anchor">
      <div className="library-bulk-toolbar">
        {showSelection && selectedGames.length > 0 && (
          <>
            <strong className="library-bulk-count">{L(`${count} sélectionnée${selectedGames.length !== 1 ? 's' : ''}`, `${count} selected`)}</strong>
            <button type="button" className="tertiary-button library-bulk-clear" onClick={onClearSelection} disabled={analysisBusy}>{L('Effacer la sélection', 'Clear selection')}</button>
            {onDelete && <button type="button" className="danger-button library-bulk-delete" onClick={onDelete} disabled={analysisBusy}><Trash2 size={13} aria-hidden="true" /> {L('Supprimer', 'Delete')}</button>}
            <button type="button" className="primary-button" onClick={onAnalyzeSelected} disabled={analysisBusy}>
              <ScanSearch size={13} aria-hidden="true" /> {selectedGames.length === 1 ? L('Analyser la partie', 'Analyse the game') : L(`Analyser les ${count} parties`, `Analyse the ${count} games`)}
            </button>
          </>
        )}
        {bulkStatus && <div className="library-bulk-status" role="status">{bulkStatus}</div>}
        {analysisError && <div className="library-bulk-error" role="alert">{analysisError}</div>}
      </div>
    </div>
  );
}
