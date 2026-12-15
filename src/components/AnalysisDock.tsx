import { useEffect, useMemo, useState } from "react";
import { ChevronUp, Minus, Square, X } from "lucide-react";
import type { LibraryGame } from "../lib/library";
import { L } from "../lib/hints/core";
import { useI18n } from "../hooks/useI18n";
import { pliesFromEnd, remainingSeriesMs } from "../lib/analysisSpeed";
import { formatApproxDuration } from "../lib/numbers";

type Progress = { done: number; total: number; label: string; deep?: boolean };

/**
 * Analysis banner present on all tabs (the library has its own): progress and “Arrêter” during the computation,
 * then “terminée” until it is opened or closed. A single game: it opens it; several: it goes back to the list, at the last one.
 */
export default function AnalysisDock({ running, finished, games, progress, depth, onStop, onOpen, onDismiss }: {
  /** Game in progress (and its rank in the batch); null outside a computation. */
  running: { gameId: string; current: number; total: number; games?: LibraryGame[] } | null;
  finished: { gameIds: string[] } | null;
  games: LibraryGame[];
  progress: Progress;
  /** Analysis depth: the time left is priced from what this device measured at that depth. */
  depth: number;
  onStop: () => void;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { language } = useI18n();
  // Collapsed to a pill in the corner so as not to hide the board; unfolds again as soon as the analysis stops.
  const [collapsed, setCollapsed] = useState(false);
  const isRunning = running !== null;
  useEffect(() => { if (!isRunning) setCollapsed(false); }, [isRunning]);
  const series = running?.games;
  const fromEnd = useMemo(() => (series && series.length > 1 ? pliesFromEnd(series) : null), [series]);
  const versus = (id: string) => {
    const game = games.find((entry) => entry.id === id);
    return game ? L(`${game.white} contre ${game.black}`, `${game.white} vs ${game.black}`) : "";
  };
  if (running) {
    const pct = progress.total > 0 ? Math.floor((progress.done / progress.total) * 100) : 0;
    const left = fromEnd && running.current > 0 ? remainingSeriesMs(fromEnd, running.current - 1, progress.total > 0 ? progress.done / progress.total : 0, depth) : null;
    const leftText = left === null ? "" : ` · ${language === "fr" ? `reste ${formatApproxDuration(left, language)}` : `${formatApproxDuration(left, language)} left`}`;
    const lead = running.total > 1 ? `${L("Partie", "Game")} ${running.current}/${running.total}${leftText}` : "";
    const stop = running.total > 1 ? L("Arrêter la série", "Stop the batch") : L("Arrêter l'analyse", "Stop the analysis");
    const fill = { transform: `scaleX(${progress.total > 0 ? progress.done / progress.total : 0})` };
    if (collapsed) {
      const expand = L("Afficher l'analyse", "Show the analysis");
      return (
        <button type="button" className="undo-toast analysis-dock is-collapsed" onClick={() => setCollapsed(false)} aria-label={expand} title={expand}>
          <span className="analysis-dock-pct">{progress.total > 0 ? `${pct} %` : L("Analyse", "Analysis")}</span>
          <ChevronUp size={14} aria-hidden="true" />
          <span className="analysis-dock-bar" aria-hidden="true" style={fill} />
        </button>
      );
    }
    return (
      <div className="undo-toast analysis-dock" role="status" aria-live="polite">
        <span className={`analysis-dock-text${lead ? " is-series" : ""}`}>{lead && <><span className="analysis-dock-lead">{lead}</span><span className="analysis-dock-sep"> · </span></>}<span className="analysis-dock-versus">{versus(running.gameId)}</span></span>
        {progress.total > 0 && <strong className="analysis-dock-pct">{progress.deep ? `${L("Approfondissement", "Deepening")} · ` : ""}{pct} %</strong>}
        <button type="button" className="analysis-dock-close" onClick={() => setCollapsed(true)} aria-label={L("Réduire", "Minimise")} title={L("Réduire", "Minimise")}><Minus size={14} aria-hidden="true" /></button>
        <button type="button" className="analysis-dock-stop" onClick={onStop} aria-label={stop} title={stop}><Square size={12} fill="currentColor" aria-hidden="true" /></button>
        <span className="analysis-dock-bar" aria-hidden="true" style={{ transform: `scaleX(${progress.total > 0 ? progress.done / progress.total : 0})` }} />
      </div>
    );
  }
  if (!finished) return null;
  const many = finished.gameIds.length > 1;
  return (
    <div className="undo-toast analysis-dock" role="status" aria-live="polite">
      <span className="analysis-dock-text">{many ? L(`${finished.gameIds.length} parties analysées`, `${finished.gameIds.length} games analysed`) : `${L("Analyse terminée", "Analysis finished")} · ${versus(finished.gameIds[0])}`}</span>
      <button type="button" className="undo-toast-action" onClick={onOpen}>{many ? L("Voir les parties", "Show games") : L("Ouvrir", "Open")}</button>
      <button type="button" className="analysis-dock-close" onClick={onDismiss} aria-label={L("Fermer", "Close")}><X size={14} aria-hidden="true" /></button>
    </div>
  );
}
