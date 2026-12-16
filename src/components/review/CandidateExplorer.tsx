import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, ChevronRight, Loader2, RotateCcw } from "lucide-react";
import { Chess } from "chess.js";
import { applyUci } from "../../lib/exerciseSequence";
import { classificationLabel, formatEvaluation, frenchSan } from "../../lib/reviewFormat";
import { getActiveLanguage, tr } from "../../i18n";
import ClassificationIcon from "./ClassificationIcon";
import { isTypingTarget } from "../../lib/keyboard";
import { onPress } from "../../lib/press";
import { candidateLineClasses, weakCandidateLines } from "../../lib/candidateWeakness";
import type { useCandidateLines } from "../../hooks/useCandidateLines";

/**
 * Notations already computed, per language, position and variation: the variations list changes identity several times for the
 * same position (cache, then engine lines), and returning to a move asks for the same ones again. Replaying a variation with
 * chess.js is costly (the notation of each move regenerates all legal moves).
 */
const sanCache = new Map<string, string[]>();
const SAN_CACHE_SIZE = 300;

function pvToSan(fen: string, pv: string[]): string[] {
  const key = `${getActiveLanguage()}|${fen}|${pv.join(" ")}`;
  const cached = sanCache.get(key);
  if (cached) return cached;
  const san = replayToSan(fen, pv);
  if (sanCache.size >= SAN_CACHE_SIZE) sanCache.delete(sanCache.keys().next().value!);
  sanCache.set(key, san);
  return san;
}

function replayToSan(fen: string, pv: string[]): string[] {
  const chess = new Chess(fen);
  const san: string[] = [];
  for (const uci of pv) {
    const move = applyUci(chess, uci);
    if (!move) break;
    san.push(frenchSan(move.san));
  }
  return san;
}

type CandidateExplorerProps = {
  fen: string;
  candidates: ReturnType<typeof useCandidateLines>;
  /** Move actually played in the game (UCI) and its class: the line that starts with it carries the verdict badge. */
  playedUci?: string | null;
  playedClass?: string | null;
  /** Lines not computed on purpose (opponent's move left uncommented): line 1 (game analysis) is shown, the others stay as an empty skeleton, so the block does not vanish and reappear from one move to the next. */
  idle?: boolean;
  /** Position without a move played (free exploration): each line carries its ranking against the best. */
  ranked?: boolean;
  /** “Masquer les coups”: on desktop, folded to start with whatever the saved choice, which comes back once the moves are shown. */
  optIn?: boolean;
  /** ← at the start of the variation, where moves were played before it: leaves it and steps back. */
  onBeforeStart?: () => void;
  /** → at the end of the variation: carries on past it (not on a held key). */
  onAfterEnd?: () => void;
};

const FOLD_KEY = "chessgraal-variants-open-v1";
function readOpen(): boolean {
  try { return localStorage.getItem(FOLD_KEY) === "1"; } catch { return false; }
}

/** Delay before the search fill shows: shorter searches would only flash. */
const FILL_DELAY_MS = 900;

/** Stockfish's top 3 for the position, replayable half-move by half-move on the board. On desktop, the list is folded by default (Galahad first); the choice is remembered. */
export default function CandidateExplorer({ fen, candidates, playedUci = null, playedClass = null, idle = false, ranked = false, optIn = false, onBeforeStart, onAfterEnd }: CandidateExplorerProps) {
  // The engine gives scores from the point of view of the side that is playing; they are shown from White's point of view, like the evaluation bar (lichess, chess.com): +4.86 here is +4.86 on the bar.
  const whiteSign = fen.split(" ")[1] === "b" ? -1 : 1;
  const { lines, count, loading, searchProgress, error, retry, selected, selectedLine, ply, showLine, exitLine, setHovered, extraFrom, pendingIndex, evaluating } = candidates;
  /** Line waiting for the engine: skeleton in the place it will take (same height, no jump in the list). */
  const skeletonRow = (rank: number) => (
    <div className="candidate-item candidate-skeleton" key={`sk${rank}`} aria-hidden="true">
      <span className="candidate-rank">{rank + 1}</span>
      <span className="candidate-main">
        {/* Same tags as the real card (and an invisible badge): the per-mode styles (column, line hidden on mobile) therefore also apply to the skeleton, at the same height. */}
        <span className="candidate-head">
          <span className="candidate-move"><strong>&#8203;<i className="sk sk-move" /></strong><span className="candidate-played" style={{ visibility: "hidden" }} /></span>
          <strong className="candidate-score">&#8203;<i className="sk sk-score" /></strong>
        </span>
        <small>&#8203;<i className="sk sk-pv" /></small>
      </span>
    </div>
  );
  // Only line 1 (analysis of the game) is known: the following ones arrive with the multi-line computation.
  const pendingRanks = (loading || idle) && !error ? Array.from({ length: Math.max(0, count - lines.length) }, (_, i) => lines.length + i) : [];
  // Columns of the list, the same for the cards and their skeletons: without them, 5 skeletons wrapped where 5 cards fit on one row.
  const slots = lines.length > 0 ? lines.length + pendingRanks.length : count;
  const listLayout = { className: `candidate-list${slots > 3 ? " is-compact" : ""}`, style: { "--candidate-count": Math.max(3, slots) } as CSSProperties };
  // Recomputed only when the variations change, not on every hover.
  const sanLines = useMemo(() => lines.map((line) => pvToSan(fen, line.pv)), [fen, lines]);
  const weakLines = useMemo(() => weakCandidateLines(lines, playedUci), [lines, playedUci]);
  const lineClasses = useMemo(() => candidateLineClasses(lines), [lines]);

  // Keyboard: ← / → previous / next half-move of the displayed variation; ← at the start of the variation resumes the game
  // (the “Reprise” button and Backspace are in the Review's control strip).
  useEffect(() => {
    if (selected === null || !selectedLine) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isTypingTarget(event)) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (ply > 0) showLine(selected, ply - 1);
        else onBeforeStart?.(); // without it we stay in the variation, “Retour à la partie” leaves it
      } else if (event.key === "ArrowRight" && ply < selectedLine.pv.length) {
        event.preventDefault();
        showLine(selected, ply + 1);
      } else if (event.key === "ArrowRight" && onAfterEnd) {
        event.preventDefault();
        if (!event.repeat) onAfterEnd();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, selectedLine, ply, showLine, exitLine, onBeforeStart, onAfterEnd]);

  // Desktop: the continuation of each variation fits on one line. That of the open variation scrolls to keep the current half-move visible;
  // “…” on the left / right (data-cut) signals what is hidden on each side, and disappears when the end is reached.
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (const small of listRef.current?.querySelectorAll<HTMLElement>(".candidate-item > .candidate-main > small") ?? []) {
      const main = small.parentElement!;
      const current = small.querySelector<HTMLElement>(".candidate-current");
      if (!current) { small.scrollLeft = 0; delete main.dataset.cut; continue; }
      const box = small.getBoundingClientRect();
      const mark = current.getBoundingClientRect();
      if (mark.right > box.right - 24) small.scrollLeft += mark.right - box.right + 40;
      else if (mark.left < box.left + 24) small.scrollLeft -= box.left - mark.left + 40;
      const cut = [small.scrollLeft > 1 && "l", small.scrollLeft + small.clientWidth < small.scrollWidth - 1 && "r"].filter(Boolean).join(" ");
      if (cut) main.dataset.cut = cut; else delete main.dataset.cut;
    }
  }, [selected, ply, lines]);

  // Depth reached by the search still running, as a tint that fills each line from left to right (CSS: --search). A quick search (a phone at the default depth)
  // would only make it flash, so it appears, faded in, once the search has lasted FILL_DELAY_MS.
  const searching = searchProgress !== undefined;
  const [filling, setFilling] = useState(false);
  useEffect(() => {
    if (!searching) { setFilling(false); return; }
    const timer = window.setTimeout(() => setFilling(true), FILL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searching]);
  const fillStyle = searchProgress ? ({ "--search": `${Math.min(100, Math.round((100 * searchProgress.depth) / searchProgress.target))}%` } as CSSProperties) : undefined;

  const [open, setOpen] = useState(readOpen);
  // Opened by hand while the moves are hidden: for this position only, the saved choice is left alone.
  const [asked, setAsked] = useState(false);
  if (!optIn && asked) setAsked(false);
  const wanted = optIn ? asked : open;
  const unfolded = wanted || selected !== null; // an open variation stays visible
  const toggle = () => {
    if (optIn) { setAsked(!asked); return; }
    setOpen(!open);
    try { localStorage.setItem(FOLD_KEY, open ? "0" : "1"); } catch { /* stockage indisponible */ }
  };

  return (
    <section className={`candidate-explorer${unfolded ? "" : " is-folded"}${idle ? " is-idle" : ""}${filling ? " is-filling" : ""}`} style={fillStyle} aria-label={tr("rv.compareLines")} aria-busy={searchProgress ? true : undefined}>
      <button type="button" className="candidate-fold" aria-expanded={unfolded} onClick={toggle} disabled={selected !== null && !wanted}>
        {unfolded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        {tr("rv.stockfishLines")}
        {/* Desktop only (the fold title is): the search takes seconds there, a second on a phone. */}
        {searchProgress && <span className="candidate-depth" aria-hidden="true">{searchProgress.depth}/{searchProgress.target}</span>}
      </button>
      {error && <p className="candidate-error" role="alert">{error} <button type="button" className="secondary-button" onClick={retry}><RotateCcw size={16} aria-hidden="true" />{tr("rv.retry")}</button></p>}
      {lines.length === 0 && (idle || !error) && (
        <>
        <div {...listLayout} aria-hidden="true">
          {Array.from({ length: count }, (_, rank) => skeletonRow(rank))}
        </div>
        </>
      )}
      {lines.length > 0 && (
        <>
          {/* Mobile: all the variations fit on a single row (one column per line, compact version beyond 3). */}
          <div ref={listRef} {...listLayout}>
            {lines.map((line, lineIndex) => {
              const sanLine = sanLines[lineIndex];
                            // Index of the last half-move played on the board in this variation (-1 if none).
              const currentPly = selected === lineIndex ? ply - 1 : -1;
              // Worse than the move played: indicative card, greyed out, that cannot be opened (unless it already is).
              const weak = weakLines[lineIndex] && selected !== lineIndex;
              // Review: each line carries its badge (the move played, its real verdict in the game; the others, their ranking against the best).
              const isPlayed = !!playedUci && line.pv[0] === playedUci;
              // A single star per position: the move played that is not the 1st line is “Meilleur” only in the game's verdict, not in this ranking.
              const badgeClass = isPlayed ? (playedClass === "best" && lineIndex > 0 ? lineClasses[lineIndex] ?? playedClass : playedClass) : playedUci || ranked ? lineClasses[lineIndex] ?? null : null;
              return (
                <button
                  type="button"
                  key={`${line.pv[0]}-${lineIndex}`}
                  className={`candidate-item ${selected === lineIndex ? "active" : ""}${selected === lineIndex && evaluating ? " evaluating" : ""}${weak ? " is-weak" : ""}${isPlayed ? " is-played" : ""}`}
                  aria-disabled={weak || undefined}
                  style={{
                    ...(isPlayed ? { "--played": `var(--cls-${badgeClass ?? "book"})` } : null),
                    ...(selected === lineIndex && evaluating ? { "--progress": String(evaluating.done / Math.max(1, evaluating.total)) } : null),
                  } as CSSProperties}
                  {...onPress(() => {
                    // A greyed-out card cannot be opened, but stays hoverable (its arrow shows on the board).
                    if (weak) return;
                    if (selected !== lineIndex) { showLine(lineIndex, 1); return; }
                    // Leaving: the line must no longer stay highlighted (focus, highlighted arrow on the board).
                    exitLine();
                    setHovered(null);
                    (document.activeElement as HTMLElement | null)?.blur?.();
                  }, { mouseOnly: true })}
                  aria-pressed={selected === lineIndex}
                  title={weak ? tr("rv.weakLine") : selected === lineIndex && evaluating ? tr("rv.evaluatingLine", { done: evaluating.done, total: evaluating.total }) : undefined}
                  onMouseEnter={() => setHovered(lineIndex)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(lineIndex)}
                  onBlur={() => setHovered(null)}
                >
                  <span className="candidate-rank" title={lineIndex >= extraFrom ? tr("rv.yourMove") : undefined}>{lineIndex + 1}</span>
                  <span className="candidate-main">
                    <span className="candidate-head">
                      <span className="candidate-move">
                        <strong className={currentPly === 0 ? "candidate-current" : undefined}>{sanLine[0] ?? line.pv[0]}</strong>
                        {badgeClass && (
                          <span className="candidate-played" style={{ "--played": `var(--cls-${badgeClass})` } as CSSProperties} title={isPlayed ? tr("rv.playedMoveClass", { label: classificationLabel(badgeClass) }) : classificationLabel(badgeClass)}>
                            <ClassificationIcon classification={badgeClass} />
                          </span>
                        )}
                        {isPlayed && !badgeClass && <span className="candidate-played" title={tr("rv.playedMove")} />}
                      </span>
                      <strong className="candidate-score" title={line.depth ? tr("rv.depthReached", { depth: line.depth }) : undefined}>{lineIndex === pendingIndex ? <><Loader2 size={13} className="candidate-played-spin" aria-hidden="true" /> {tr("rv.computing")}</> : line.mate != null ? `${tr("fmt.mate")} ${line.mate * whiteSign > 0 ? "+" : ""}${line.mate * whiteSign}` : formatEvaluation(line.scoreCp * whiteSign)}</strong>
                    </span>
                    <small>{sanLine.slice(1).map((san, index) => <span key={index}><span className={currentPly === index + 1 ? "candidate-current" : undefined}>{san}</span>{" "}</span>)}</small>
                  </span>
                </button>
              );
            })}
            {pendingRanks.map(skeletonRow)}
          </div>
        </>
      )}
    </section>
  );
}
