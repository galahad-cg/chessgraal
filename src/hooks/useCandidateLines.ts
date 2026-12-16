import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { L } from "../lib/hints/core";
import { acquireArrowEngine, acquireEngine, type EngineLease } from "../lib/enginePool";
import { EngineCrashError } from "../lib/stockfish";
import { cacheEvaluation } from "../lib/evaluationCache";
import { asLineFromBefore } from "../lib/engineScore";
import { expectedScore } from "../lib/accuracy";
import { applyUci } from "../lib/exerciseSequence";
import { soundKindForMove, type BoardSoundKind } from "../lib/boardSound";
import { completeMatePv, matePvIsShort } from "../lib/matePv";
import { whitePovScore } from "../lib/reviewFormat";
import type { EngineEval } from "../lib/types";
import { lineMoveVerdict, useLineEvaluation } from "./useLineEvaluation";

const CANDIDATE_COUNT = 3;
const MAX_CANDIDATES = 5;
/** Avoids launching an engine at every press on the navigation arrows. */
const START_DELAY_MS = 300;
/** Maximum processor time per position for the variations: beyond it, we keep the last finished depth (depth 22: tens of seconds). */
export const CANDIDATE_BUDGET_MS = 15000;
/** The arrows are drawn once from a search still running, at the first report this deep (about 3 s on a computer): the best move is already right most of the time. They then stay put until the verdict is final. */
export const FIRST_ARROWS_DEPTH = 16;
const NO_LINES: EngineEval[] = [];
const NO_FENS: string[] = [];
const SESSION_LINES_LIMIT = 300;
const STORAGE_KEY = "chessgraal-candidate-lines-v1";
/** Variations already computed, per position and depth: they survive a tab change and a page reload. */
let sessionLines: Map<string, EngineEval[]> | null = null;
let saveTimer = 0;

function isStoredLine(value: unknown): value is EngineEval {
  const line = value as Partial<EngineEval> | null;
  return !!line && Number.isFinite(line.scoreCp) && Number.isFinite(line.depth) && Array.isArray(line.pv) && line.pv.every((move) => typeof move === "string");
}

function store(): Map<string, EngineEval[]> {
  if (sessionLines) return sessionLines;
  sessionLines = new Map();
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (Array.isArray(entries)) {
      for (const entry of entries.slice(-SESSION_LINES_LIMIT)) {
        if (Array.isArray(entry) && typeof entry[0] === "string" && Array.isArray(entry[1]) && entry[1].every(isStoredLine)) sessionLines.set(entry[0], entry[1]);
      }
    }
  } catch {
    /* unreadable or unavailable storage: we start again from an empty cache */
  }
  return sessionLines;
}

/** Cache key per number of lines requested (the 3-line key stays `fen|depth`, as before). */
const countKey = (key: string, n: number) => (n === CANDIDATE_COUNT ? key : `${key}|${n}`);

/**
 * A deeper search of the same position satisfies a shallower request, as for `evaluationCache`: going back from depth 30 to 25 shows the lines at 30 straight away.
 * What counts is the depth the lines really reached (the time budget may have cut a search short), never the depth that was asked for.
 */
function deeperLines(key: string, count: number): EngineEval[] | undefined {
  const split = key.lastIndexOf("|");
  const prefix = key.slice(0, split + 1);
  const depth = Number(key.slice(split + 1));
  let best: EngineEval[] | undefined;
  let bestDepth = depth - 1;
  for (const [stored, lines] of store()) {
    if (!stored.startsWith(prefix) || lines.length === 0) continue;
    const [askedDepth, askedCount] = stored.slice(prefix.length).split("|").map(Number);
    if (askedDepth <= depth || (askedCount ?? CANDIDATE_COUNT) < count) continue;
    const reached = Math.min(...lines.map((line) => line.depth));
    if (reached > bestDepth) { best = lines; bestDepth = reached; }
  }
  return best?.slice(0, count);
}

/** Lines computed elsewhere for a position: its variations are then shown straight away. */
export function rememberCandidateLines(fen: string, depth: number, count: number, lines: EngineEval[]) {
  if (lines.length > 0) rememberLines(countKey(`${fen}|${depth}`, count), lines);
}

function rememberLines(key: string, lines: EngineEval[]) {
  const known = store();
  known.delete(key);
  if (known.size >= SESSION_LINES_LIMIT) known.delete(known.keys().next().value!);
  known.set(key, lines);
  // A single write for a burst of positions.
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...known])); } catch { /* quota reached: the session cache is enough */ }
  }, 1000);
}

export function clearSessionLines() {
  window.clearTimeout(saveTimer);
  sessionLines = new Map();
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* stockage indisponible */ }
}

type Options = {
  /** Position analysed (the one preceding the selected move). */
  fen: string;
  depth: number;
  enabled: boolean;
  /** Changes at each new displayed position: the replayed variation is then abandoned. */
  resetKey: unknown;
  /** Selects line 1 (without replaying anything) as soon as the variations are computed. */
  autoSelect?: boolean;
  /** Best line already known (with a stable reference): displayed straight away, replaced by the engine's variations. */
  seed?: EngineEval[];
  /** Move played in the game and its score recorded by the analysis (player's point of view, stable reference): it replaces the one from the live calculation. */
  playedScore?: { uci: string; scoreCp: number; mate: number | null };
  /** Sound of each half-move replayed in a variation. */
  playBoardSound?: (kind: BoardSoundKind) => void;
  /** Neighbouring positions whose variations are computed in advance, once those of the displayed position are ready. */
  prefetch?: string[];
  /** Number of variations to compute and expose (1 to 5, 3 by default). */
  count?: number;
  /** Position shown as long as no variation is open, if it differs from `fen` (Review: after the move played): opening a variation first undoes this move, then plays the variation's. */
  openFrom?: string;
  /** Only the lines already known (game analysis's best line, cache) are exposed: nothing is computed, nor in advance (opponent's move left uncommented). */
  lazy?: boolean;
};

/** Pause between the return of the move played and the first move of the variation (slightly longer than a piece's animation). */
const OPEN_STAGE_MS = 320;

/**
 * The three best Stockfish variations of the position, computed automatically (with a session cache
 * per position and depth), and the variation possibly replayed on the board.
 */
export function useCandidateLines({ fen, depth, enabled, resetKey, autoSelect = false, seed, playedScore, playBoardSound, prefetch = NO_FENS, count = CANDIDATE_COUNT, openFrom, lazy = false }: Options) {
  const currentKey = `${fen}|${depth}`;
  // A 5-line calculation also serves for 4, 3, 2 or 1.
  const cachedFor = (key: string) => {
    if (!enabled) return undefined;
    for (let n = count; n <= MAX_CANDIDATES; n++) {
      const cached = store().get(countKey(key, n));
      if (cached) return cached.slice(0, count);
    }
    return deeperLines(key, count);
  };
  const [computed, setComputed] = useState<{ key: string; lines: EngineEval[]; partial?: boolean }>(() => ({ key: currentKey, lines: cachedFor(currentKey) || [] }));
  // Depth reached by the search still running: it only feeds the counter and the progress bar, never the lines.
  const [reached, setReached] = useState<{ key: string; depth: number } | null>(null);
  // The variations of another position (render just after a move change) are never exposed;
  // those already cached are, from this first render (no passage through an empty list, hence a single calculation of the comment).
  const sliced = useMemo(() => computed.lines.slice(0, count), [computed.lines, count]);
  const computedLines = computed.key === currentKey ? sliced : cachedFor(currentKey) || NO_LINES;
  // The best line of the game's analysis stands in as the first variation before the calculation ends; as soon as the multi-line calculation
  // is ready, its lines (sorted by score) replace it: two calculations of the same position may differ by a few centipawns,
  // and the list must stay ordered (the displayed best move may therefore change once, just after opening).
  const baseLines = useMemo(() => {
    const base = !enabled || !seed?.length || computedLines.length > 0 ? computedLines : seed;
    // The move played keeps the game analysis's score (the bar's); the list, hence the arrow, is re-ranked with this score.
    if (!playedScore || !base.some((line) => line.pv[0] === playedScore.uci)) return base;
    const value = (line: EngineEval) => expectedScore(line.scoreCp, line.mate ?? null);
    return base
      .map((line) => (line.pv[0] === playedScore.uci ? { ...line, scoreCp: playedScore.scoreCp, mate: playedScore.mate } : line))
      .sort((a, b) => value(b) - value(a));
  }, [computedLines, enabled, seed, playedScore]);
  // Moves played outside the variations: extra lines computed on demand, explorable like the others.
  const [extra, setExtra] = useState<{ key: string; items: EngineEval[]; pending: number | null }>({ key: "", items: [], pending: null });
  const extraItems = extra.key === currentKey ? extra.items : NO_LINES;
  // Variations carried on past their end: the full line, which replaces the one it starts with.
  const [extended, setExtended] = useState<{ key: string; pvs: string[][] }>({ key: "", pvs: [] });
  const lines = useMemo(() => {
    const all = extraItems.length ? [...baseLines, ...extraItems] : baseLines;
    if (extended.key !== currentKey || !extended.pvs.length) return all;
    return all.map((line) => {
      const pv = extended.pvs.find((full) => full.length > line.pv.length && line.pv.every((move, i) => full[i] === move));
      return pv ? { ...line, pv } : line;
    });
  }, [baseLines, extraItems, extended, currentKey]);
  const extraEngineRef = useRef<EngineLease | null>(null);
  const setLines = (next: EngineEval[]) => setComputed({ key: currentKey, lines: next });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const crashRetry = useRef({ key: "" });
  const [selected, setSelected] = useState<number | null>(null);
  const [ply, setPly] = useState(0);
  const [lineFen, setLineFen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  // Must precede the calculation effect: a cached variation is set again right after the reset.
  const stageTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(stageTimer.current), []);

  useEffect(() => {
    window.clearTimeout(stageTimer.current);
    setLineFen(null);
    setSelected(null);
    setPly(0);
    setLines([]);
    setError("");
    setExtra({ key: "", items: [], pending: null });
    setExtended({ key: "", pvs: [] });
    extraEngineRef.current?.release();
    extraEngineRef.current = null;
  }, [resetKey]);

  useEffect(() => () => extraEngineRef.current?.release(), []);

  useEffect(() => {
    if (!enabled) return;
    // Same depth as the game's analysis, so that the variations' scores agree with the bar.
    const candidateDepth = depth;
    const key = `${fen}|${candidateDepth}`;
    const cached = cachedFor(key);
    if (cached) {
      setLines(cached);
      setError("");
      setLoading(false);
      return;
    }
    if (lazy) { setLoading(false); return; }

    let cancelled = false;
    let activeEngine: EngineLease | null = null;
    setReached(null);
    setLoading(true);
    setError("");
    const timer = window.setTimeout(async () => {
      const engine = acquireArrowEngine();
      activeEngine = engine;
      try {
        // The arrows appear once, at the first report deep enough, then change only with the final verdict (they would otherwise flicker at every depth); everything that reasons on the lines waits for the end.
        let firstShown = false;
        const showProgress = (partial: EngineEval[]) => {
          const shown = partial.filter((line) => line.pv.length > 0);
          if (cancelled || shown.length === 0) return;
          const reachedDepth = Math.min(...shown.map((line) => line.depth));
          setReached({ key: currentKey, depth: reachedDepth });
          if (firstShown || reachedDepth < FIRST_ARROWS_DEPTH) return;
          firstShown = true;
          setComputed({ key: currentKey, lines: shown.slice(0, count), partial: true });
        };
        const result = (await engine.evaluateMultiPV(fen, candidateDepth, count, CANDIDATE_BUDGET_MS, showProgress)).filter((line) => line.pv.length > 0);
        if (cancelled) return;
        rememberLines(countKey(key, count), result);
        if (result[0]) cacheEvaluation(fen, candidateDepth, result[0]);
        setLines(result.slice(0, count));
      } catch (err) {
        if (cancelled) return;
        // A crashed worker restarts by itself: one silent second attempt per position before showing an error.
        if (err instanceof EngineCrashError && crashRetry.current.key !== key) { crashRetry.current.key = key; setRetryCount((n) => n + 1); return; }
        setError(err instanceof Error ? err.message : L("Impossible d’analyser les coups candidats.", "Cannot analyse the candidate moves."));
      } finally {
        engine.release();
        if (!cancelled) setLoading(false);
      }
    }, START_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      activeEngine?.release();
      setLoading(false);
    };
  }, [enabled, depth, fen, retryCount, resetKey, count, lazy]);

  // Stockfish cuts its lines at its search depth: a “mate in 15” may stop well before the mate. We extend them, once per position.
  const completed = useRef(new Set<string>());
  useEffect(() => {
    // The mate announced on screen is that of the move played (score of the game's analysis), not necessarily that of this calculation.
    const announced = (line: EngineEval): EngineEval => (playedScore && line.pv[0] === playedScore.uci ? { ...line, scoreCp: playedScore.scoreCp, mate: playedScore.mate } : line);
    if (!enabled || computed.partial || computed.key !== currentKey || !computed.lines.some((line) => matePvIsShort(fen, announced(line)))) return;
    const key = countKey(currentKey, count);
    if (completed.current.has(key)) return;
    completed.current.add(key);
    let cancelled = false;
    const engine = acquireEngine();
    (async () => {
      try {
        const full: EngineEval[] = [];
        for (const line of computed.lines) full.push({ ...line, pv: (await completeMatePv(engine, fen, announced(line), () => cancelled)).pv });
        if (cancelled) { completed.current.delete(key); return; }
        rememberLines(key, full);
        setComputed({ key: currentKey, lines: full });
      } catch {
        completed.current.delete(key);
      } finally {
        engine.release();
      }
    })();
    return () => { cancelled = true; engine.release(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computed, enabled, currentKey, count]);

  // Once the variations of the displayed position are shown, the free engine computes those of the neighbouring positions (next move, previous move):
  // when we go there, they are already cached and displayed straight away, like line 1.
  const prefetchKey = prefetch.join("|");
  // No computing ahead as long as a variation is open: the engine serves the line shown (Galahad's reading included).
  // Lazy: nothing is computed for this position, but its neighbours (the player's moves) are still prepared.
  const ready = enabled && (lazy || (computed.key === currentKey && computed.lines.length > 0)) && !loading && selected === null;
  useEffect(() => {
    if (!ready || !prefetchKey) return;
    let cancelled = false;
    let activeEngine: EngineLease | null = null;
    const timer = window.setTimeout(async () => {
      for (const nextFen of prefetchKey.split("|")) {
        const key = `${nextFen}|${depth}`;
        if (cachedFor(key)) continue;
        const engine = acquireArrowEngine(true);
        activeEngine = engine;
        try {
          const result = (await engine.evaluateMultiPV(nextFen, depth, count, CANDIDATE_BUDGET_MS)).filter((line) => line.pv.length > 0);
          if (cancelled) return;
          if (result.length > 0) {
            rememberLines(countKey(key, count), result);
            cacheEvaluation(nextFen, depth, result[0]);
          }
        } catch {
          return;
        } finally {
          engine.release();
          activeEngine = null;
        }
      }
    }, START_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      activeEngine?.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, prefetchKey, depth, count]);

  // After the reset and the calculation: only when new variations arrive (X then leaves the selection empty).
  useEffect(() => {
    if (autoSelect && baseLines.length > 0 && !computed.partial) setSelected(0);
  }, [autoSelect, baseLines, computed.partial]);

  /** Replays the first `plies` half-moves of variation `index` on the board. */
  function showLine(index: number, plies: number) {
    const line = lines[index];
    if (!line) return;
    window.clearTimeout(stageTimer.current);
    try {
      const chess = new Chess(fen);
      for (const uci of line.pv.slice(0, plies)) {
        if (!applyUci(chess, uci)) throw new Error(L("La variante contient un coup illégal.", "The variation contains an illegal move."));
      }
      const target = chess.fen();
      // Opening from the game: the move played goes back first (start of the variation), then the variation's move animates by itself.
      if (lineFen === null && openFrom && plies > 0 && openFrom !== target) {
        setSelected(index);
        setPly(0);
        setLineFen(fen);
        stageTimer.current = window.setTimeout(() => {
          setPly(plies);
          setLineFen(target);
        }, OPEN_STAGE_MS);
        return;
      }
      setSelected(index);
      setPly(plies);
      setLineFen(target);
    } catch {
      setError(L("Cette variante n’a pas pu être rejouée légalement.", "This variation could not be replayed legally."));
    }
  }

  /** Adds (or reopens) the line of the move played `uci` outside the variations, and computes its continuation with Stockfish. Returns the line's index. */
  function playExtra(uci: string, afterFen: string): number {
    const existing = extraItems.findIndex((line) => line.pv[0] === uci);
    const index = baseLines.length + (existing >= 0 ? existing : extraItems.length);
    setSelected(index);
    setPly(1);
    setLineFen(afterFen);
    if (existing >= 0) return index;
    const key = currentKey;
    setExtra({ key, items: [...extraItems, { scoreCp: 0, mate: null, depth: 0, pv: [uci] }], pending: index });
    extraEngineRef.current?.release();
    const engine = acquireEngine();
    extraEngineRef.current = engine;
    const settle = (full?: EngineEval) => setExtra((old) => old.key !== key ? old : {
      ...old,
      items: full ? old.items.map((line, i) => (baseLines.length + i === index ? full : line)) : old.items,
      pending: null,
    });
    engine.evaluate(afterFen, depth, undefined, true).then(async (result) => {
      if (extraEngineRef.current !== engine) return;
      // The engine's score is from the point of view of the side to move after the move: we bring it back to the one who played it.
      const line: EngineEval = {
        ...asLineFromBefore(result),
        depth: result.depth,
        pv: [uci, ...result.pv],
      };
      // The line is shown right away; an announced mate (“mat en 15”) whose line is cut is extended up to the checkmate.
      settle(line);
      if (!matePvIsShort(fen, line)) return;
      const full = await completeMatePv(engine, fen, line, () => extraEngineRef.current !== engine);
      if (extraEngineRef.current === engine && full !== line) settle(full);
    }).catch(() => { if (extraEngineRef.current === engine) settle(); }).finally(() => {
      engine.release();
      if (extraEngineRef.current === engine) extraEngineRef.current = null;
    });
    return index;
  }

  /** Returns to the state before a reading: no variation (`null`), the chosen line without a move played (`ply` 0, as in Position), or the variation at this half-move. */
  function returnTo(index: number | null, plies: number) {
    if (index === null) { exitLine(); return; }
    if (plies === 0) { setSelected(index); setPly(0); setLineFen(null); return; }
    showLine(index, plies);
  }

  /** At the end of the open variation: carries it on with `more` and shows the first of these moves. */
  function extendLine(more: string[]) {
    if (!selectedLine || lineFen === null || ply < selectedLine.pv.length || !more.length) return;
    const chess = new Chess(lineFen);
    if (!applyUci(chess, more[0])) return;
    // The longest one comes first: it is the one found above.
    setExtended((old) => ({ key: currentKey, pvs: [[...selectedLine.pv, ...more], ...(old.key === currentKey ? old.pvs : [])] }));
    setPly(selectedLine.pv.length + 1);
    setLineFen(chess.fen());
  }

  function exitLine() {
    window.clearTimeout(stageTimer.current);
    setLineFen(null);
    setSelected(null);
    setPly(0);
  }

  const selectedLine = selected !== null ? lines[selected] ?? null : null;
  // Successive positions of the open variation: the bar follows the score of the displayed one (computed on demand).
  const lineFens = useMemo(() => {
    if (!selectedLine) return null;
    const chess = new Chess(fen);
    const fens: string[] = [];
    for (const uci of selectedLine.pv) {
      if (!applyUci(chess, uci)) break;
      fens.push(chess.fen());
    }
    return fens;
  }, [fen, selectedLine]);
  const lineEval = useLineEvaluation({ lineFens, ply, depth, enabled });
  // Score (White) of the displayed position: that of the half-move once computed, otherwise that of the open line or the best one.
  const rootLine = selectedLine ?? lines[0];
  const whiteEval = ply > 0 && lineEval.score !== undefined ? lineEval.score : rootLine ? whitePovScore(rootLine.scoreCp, fen) : undefined;

  const lineMove = lineMoveVerdict({ pv: selectedLine?.pv, ply, rootFen: fen, rootEval: lines[0], lineFens, evaluation: lineEval });

  const soundRef = useRef(playBoardSound);
  soundRef.current = playBoardSound;
  useEffect(() => {
    const before = ply > 1 ? lineFens?.[ply - 2] : fen;
    if (!soundRef.current || !selectedLine || !before || ply === 0) return;
    const move = applyUci(new Chess(before), selectedLine.pv[ply - 1]);
    if (move) soundRef.current(soundKindForMove(move.san, Boolean(move.captured)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, ply]);

  return {
    lines,
    /** The engine's own variations are there (cached, finished, or past the first report of the search), not just the seed. */
    ready: computedLines.length > 0,
    /** Number of lines requested from the engine (settings): used to reserve room for those not yet computed. */
    count,
    loading,
    /** Depth reached so far by a search still running (the lines shown may yet change) against the depth asked for; undefined once the verdict is final. */
    searchProgress: loading && reached?.key === currentKey ? { depth: Math.min(depth, reached.depth), target: depth } : undefined,
    error,
    retry: () => setRetryCount((count) => count + 1),
    selected,
    selectedLine,
    ply,
    lineFen,
    hovered,
    setHovered,
    showLine,
    extendLine,
    returnTo,
    /** Successive positions of the open variation (null without a variation). */
    lineFens,
    /** Starting position of the variations. */
    fen,
    playExtra,
    exitLine,
    /** Index of the first extra line (the lines before it come from the engine), and of the one being computed. */
    extraFrom: baseLines.length,
    pendingIndex: extra.key === currentKey ? extra.pending : null,
    /** Score (White's point of view) of the displayed position, for the evaluation bar. */
    whiteEval,
    /** Displayed variation half-move: arrival square and verdict (null until it is computed, and on a mate). */
    lineMove,
    /** Score of the displayed half-move not yet known: the bar shows a calculation in progress. */
    computing: lineEval.busy && ply > 0 && lineEval.score === undefined,
    /** Progress of the calculation of the open variation's half-moves. */
    evaluating: lineEval.busy ? { done: lineEval.done, total: lineEval.total } : undefined,
  };
}
