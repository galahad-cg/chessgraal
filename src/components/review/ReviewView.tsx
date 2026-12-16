import "../../styles/views/lazy.css";
import { Play } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useIsMobile } from "../../lib/mobile";
import { ReviewPlayerProfile } from "../board/ReviewPlayerProfile";
import { getCapturedPieces } from "../../lib/captured";
import { asLineFromBefore } from "../../lib/engineScore";
import PositionCoach from "../PositionCoach";
import CandidateExplorer from "./CandidateExplorer";
import { useTryLines } from "./useTryLines";
import { exerciseThemes, motifNote, punishNote } from "../../lib/tacticThemes";

/** “Coup défensif” alone would repeat the best move, already explained in the bubble (“Tf1, protège le pion f2”). */
const onlyDefense = (move: ReviewMove): boolean => { const themes = exerciseThemes(move); return themes.length === 1 && themes[0] === "defense"; };
import { TermOpenContext } from "../training/ExerciseFeedback";
import { LifeReactionContext } from "./GalahadReactions";
import { useGalahadLife } from "../../hooks/useGalahadLife";
import BoardWorkspace from "./BoardWorkspace";
import InspectorTabs from "../InspectorTabs";
import { useCandidateLines } from "../../hooks/useCandidateLines";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { RESIGN_FALL_MS, soundKindForMove, type BoardSoundKind } from "../../lib/boardSound";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, nextBoardStep } from "../../lib/boardTheme";
import { useStuckPieceGuard } from "../../lib/useStuckPieceGuard";
import { useOpeningMatch } from "../../lib/useOpeningMatch";
import { theoryExitNote } from "../../lib/openings";
import { adviceFor } from "../../lib/coachAdvice";
import { openingPrincipleNote } from "../../lib/openingPrinciples";
import { endgamePrincipleNote } from "../../lib/endgamePrinciples";
import { pressShortcut } from "../../lib/keyboard";
import { clampReviewPly } from "../../lib/route";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { resignedKingSquare } from "../../lib/gameSummary";
import { downloadTextFile } from "../../lib/download";
import { annotatedPgn } from "../../lib/pgnExport";
import { getDefaultPlayer } from "../../lib/defaultPlayer";
import { clockAfterPlies, formatClock, inspectClocks } from "../../lib/clocks";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../../lib/lastMove";
import { displayClassification, getPlayerName, getTacticalMotifs, whitePovScore } from "../../lib/reviewFormat";
import { tr } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { useSettings } from "../../hooks/useSettings";
import type { ReviewResult, ReviewMove } from "../../lib/types";
import { replayLine } from "../../lib/hints";
import { capturedAfter } from "../../hooks/useBoardExploration";
import { withPieceReturn } from "../../lib/pieceReturn";
import ReviewBoardOverlays from "./ReviewBoardOverlays";
import ReviewMoveList from "./ReviewMoveList";
import ReviewNavControls from "./ReviewNavControls";
import ReviewSummaryBlock from "./ReviewSummaryBlock";
import { AnalysisProgress, GestureHint, LiveEngineBar } from "./ReviewInspectorParts";
import { loadSeenTips, markTipSeen, nextTip, type GestureTip } from "../../lib/gestureTips";
import { useForkIllustration } from "./useForkIllustration";
import { useMoveStripScroll } from "./useMoveStripScroll";
import { useReviewCoach } from "./useReviewCoach";
import { useReviewContinuation } from "./useReviewContinuation";
import { useReviewExploration, type Explored } from "./useReviewExploration";
import { useReviewNavigation } from "./useReviewNavigation";
import { variationView } from "./variationView";
import MoveNote from "./MoveNote";
import MoveNoteSheet from "./MoveNoteSheet";
import MoveNoteDialog from "./MoveNoteDialog";
import { L } from "../../lib/hints/core";
import { usePersonalNotes } from "../../hooks/usePersonalNotes";
import { notedPlies } from "../../lib/personalNotes";
import { frenchSan } from "../../lib/reviewFormat";

type InspectorTab = "coup" | "bilan";

/** Sliding of a piece when advancing or going back one move: long enough to be smooth, without delaying reading. */
const BOARD_STEP_ANIMATION_MS = 220;
/** Opening of a variation by Galahad: return of the previous move then the 1st move, slower than a navigation step. */
/** Two position changes closer together than this: the second is placed without animation (fast navigation). */
const BOARD_QUICK_STEP_MS = 140;

type ReviewViewProps = {
  result: ReviewResult;
  /** Source PGN, for the clocks (%clk). */
  pgn: string;
  index: number;
  onIndexChange: Dispatch<SetStateAction<number>>;
  depth: number;
  busy: boolean;
  analysisProgress: { done: number; total: number; label: string };
  analysisError: string;
  /** Phone: false = game summary page, true = Review. The state lives in App, because the tab bar's back arrow depends on it. */
  started: boolean;
  onStartedChange: (started: boolean) => void;
  /** Interrupts the analysis in progress: the Review keeps the previous version. */
  onStopAnalysis: () => void;
  playBoardSound: (kind?: BoardSoundKind) => void;
  /** Library game displayed: personal notes attach to it (null: no notes). */
  gameId: string | null;
};

export default function ReviewView({ result, pgn, index, onIndexChange: setIndex, depth, busy, analysisProgress, analysisError, started, onStartedChange: setStarted, onStopAnalysis, playBoardSound, gameId }: ReviewViewProps) {
  const settings = useSettings();
  const [chosenTab, setInspectorTab] = useState<InspectorTab>("coup");
  const mobile = useIsMobile();
  // Phone: a game home page (summary, curve) comes before the Review; it is skipped when arriving from an exercise (specific move).
  // Board gesture tips, on mobile: one at a time, when the user is into the game, each one until its gesture is done (or closed).
  const [seenTips, setSeenTips] = useState<ReadonlySet<GestureTip>>(loadSeenTips);
  const [lastTipPly, setLastTipPly] = useState<number | null>(null);
  function dismissTip(tip: GestureTip) {
    if (seenTips.has(tip)) return;
    setSeenTips(markTipSeen(tip));
    setLastTipPly(index);
  }
  // The Variations tab exists only on mobile (on a large screen, they are under the moves, in the Move tab).
  // Mobile: no tabs, the variations are shown under Galahad, near the arrows.
  const inspectorTab: InspectorTab = mobile ? "coup" : chosenTab;
  const moveTab = inspectorTab === "coup";
  // “Masquer les coups” mode: the next moves stay hidden until the player has played their own move on the board,
  // and no verdict is given on any move from there on until the mode is switched off.
  // Phone: the mode comes from the Settings (the page's button was removed to save height); elsewhere, it is the page's button.
  const [pageGuessMode, setGuessMode] = useState(false);
  const guessMode = mobile ? settings.hideMoves : pageGuessMode;
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();

  const currentMove = result.moves[index - 1] ?? null;
  const noteLabel = currentMove ? `${L("Ma note", "My note")} · ${currentMove.moveNumber}${currentMove.color === "w" ? "." : "…"} ${frenchSan(currentMove.san)}` : L("Ma note sur la partie", "My note on this game");
  const [noteSheet, setNoteSheet] = useState(false);
  /** Desktop: half-move whose note is being typed in the modal window (0: the game), null when nothing is being typed. */
  const [noteDialogPly, setNoteDialogPly] = useState<number | null>(null);
  // The note sheet rises to the bottom of the board (measured on opening).
  const [noteTop, setNoteTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!noteSheet) return;
    // `.review-board-swipe` is display: contents: its first visible child, the board, is measured.
    const board = [...(document.querySelector(".review-board-swipe")?.children ?? [])].find((el) => el.getBoundingClientRect().height > 0);
    setNoteTop(board ? Math.round(board.getBoundingClientRect().bottom) : null);
  }, [noteSheet]);
  const notes = usePersonalNotes();
  const noted = useMemo(() => notedPlies(notes, gameId), [notes, gameId]);
  const firstPly = clampReviewPly(0, result.moves.length);
  const currentFen = result.game.positions[index] ?? "start";
  // The selected move is analysed from the position BEFORE the move.
  const reviewPositionFen = currentMove?.fenBefore ?? currentFen;
  // Identity of the displayed position: exploration, variation, annotations and mask start again from zero when it changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const positionKey = useMemo(() => ({}), [index, result]);

  // The analysis's best move is displayed (variation 1, arrow, button) without waiting for the live computation, which is slow on a phone.
  const storedBest = useMemo(
    () => (currentMove?.pv.length ? [{ scoreCp: currentMove.evalBefore, mate: currentMove.evalBeforeMate ?? null, depth, pv: currentMove.pv }] : undefined),
    [currentMove, depth],
  );
  // The move played keeps, in the variations, the analysis score (that of the bar).
  const playedScore = useMemo(
    () => (currentMove ? { uci: currentMove.uci, ...asLineFromBefore({ scoreCp: -currentMove.evalAfterForMover, mate: currentMove.evalAfterMate ?? null }) } : undefined),
    [currentMove],
  );
  // Position reached by the moves played on the board (free exploration), and whether its last move has been judged.
  const [explored, setExplored] = useState<Explored | null>(null);
  // Move of the game found by hand: the game's own move, shown with its verdict like a try.
  const [found, setFound] = useState<ReviewMove | null>(null);
  // Mate or stalemate: there is no move left to find, so nothing waits.
  const noMoveLeft = useMemo(() => currentMove !== null && new Chess(currentMove.fenAfter).moves().length === 0, [currentMove]);
  const guessMasked = guessMode && !noMoveLeft && !explored && !(currentMove && found === currentMove);
  // A try does not reveal the game from this position on: those moves are still to be found.
  const listedMoves = guessMode ? result.moves.slice(0, index) : result.moves;
  // First half-move without a verdict: the one on screen when the moves were hidden, or an earlier one gone back to.
  const [lowest, setLowest] = useState<{ result: ReviewResult; ply: number } | null>(null);
  const hiddenFrom = !guessMode || (mobile && !started) ? null : Math.min(lowest?.result === result ? lowest.ply : index, index);
  if (hiddenFrom === null ? lowest !== null : lowest?.result !== result || lowest.ply !== hiddenFrom) setLowest(hiddenFrom === null ? null : { result, ply: hiddenFrom });
  /** No verdict cue on screen (bar, badges, arrows, Galahad), even once the move has been played; a finished game has nothing left to find. */
  const blind = guessMode && !noMoveLeft;
  const lineCount = settings.bestLines;
  const whitePlayer = getPlayerName(result.game.headers, "White");
  const blackPlayer = getPlayerName(result.game.headers, "Black");
  const trackedPlayer = getDefaultPlayer().toLocaleLowerCase();
  // Centred on the tracked player; failing identification, on White.
  const playerColor: "w" | "b" = trackedPlayer && blackPlayer.toLocaleLowerCase().includes(trackedPlayer) && !whitePlayer.toLocaleLowerCase().includes(trackedPlayer) ? "b" : "w";
  // The move that ends the game (mate, resignation, draw, stalemate) is always commented, animation included, whatever the setting.
  // “Coups de l'adversaire” setting unchecked: Galahad stays but only reacts (avatar alone, on the tracked player's side), no best-move arrows, no variations on its moves (red arrows kept).
  const endsGame = currentMove !== null && (currentMove.san.endsWith("#") || (currentMove === result.moves.at(-1) && (result.game.headers.Result ?? "*") !== "*"));
  // Opponent move with the setting off: no variations or arrows (only line 1, already known), whatever the move; Galahad comments on it only if it ends the game.
  const quietOpponent = !settings.opponentMoves && currentMove !== null && currentMove.color !== playerColor;
  const skipOpponent = quietOpponent && !endsGame;
  // Next move, then previous move: their variations are computed in advance to be displayed right away.
  const prefetchFens = useMemo(
    // Opponent's moves left uncommented have no variations: they are not prepared.
    () => [result.moves[index], result.moves[index - 2]].filter((move): move is ReviewMove => !!move && (settings.opponentMoves || move.color === playerColor)).map((move) => move.fenBefore),
    [result, index, settings.opponentMoves, playerColor],
  );
  const gameLines = useCandidateLines({
    fen: reviewPositionFen,
    depth,
    enabled: currentMove !== null && !busy && !guessMasked && !explored,
    resetKey: positionKey,
    seed: storedBest,
    playedScore,
    prefetch: prefetchFens,
    playBoardSound,
    count: lineCount,
    openFrom: currentMove?.fenAfter,
    lazy: quietOpponent,
  });
  // In a free exploration the variations are those of the explored position. They wait for the verdict of the move that led there,
  // then for the arrows of that move: one search at a time.
  const [tryReady, setTryReady] = useState("");
  const exploredOver = useMemo(() => Boolean(explored) && new Chess(explored!.fen).moves().length === 0, [explored]);
  const exploredLines = useCandidateLines({
    fen: explored?.fen ?? reviewPositionFen,
    depth,
    enabled: Boolean(explored?.judged) && !exploredOver && !busy && !guessMasked,
    lazy: explored !== null && explored.from !== tryReady,
    resetKey: explored?.fen ?? positionKey,
    playBoardSound,
    count: lineCount,
  });
  /** The variations on screen: everything that lists, draws or browses them reads these. */
  const candidates = explored ? exploredLines : gameLines;
  const lineFen = candidates.lineFen;

  const mainLineCaptured = useMemo(() => getCapturedPieces(result, index), [result, index]);
  const beforeMoveCaptured = useMemo(() => getCapturedPieces(result, Math.max(0, index - 1)), [result, index]);
  const gameFen = currentMove?.fenAfter ?? currentFen;
  const { forkArrows, onTermOpen } = useForkIllustration({ currentMove, gameFen, index, lineSelected: candidates.selected, linePly: candidates.ply, playBoardSound });
  const { exploration, explorationPly, setExplorationPly, branchOrigin, explorationLine, explorationReplay, previewPly, previewFen, previewMove, previewArrow, extendExploration } = useReviewExploration({
    currentMove, currentFen, mainLineCaptured, beforeMoveCaptured, depth, candidates, onExploredLine: explored !== null, positionKey, playBoardSound, setExplored,
    follow: (uci) => {
      const next = result.moves[index];
      if (next?.uci !== uci) return false;
      goTo(index + 1);
      setFound(next);
      return true;
    },
  });
  const explorationFen = exploration.fen;
  const lastExplorationMove = exploration.lastMove;
  // The last try's arrows, like a game move's: not for an opponent's one left uncommented.
  const quietTry = !settings.opponentMoves && lastExplorationMove !== null && lastExplorationMove.color !== playerColor;
  const tried = useTryLines({ exploration, depth, count: lineCount, enabled: !busy && !guessMasked && !quietTry });
  const triedFen = tried.move && (quietTry || tried.lines.ready || tried.lines.error) ? tried.move.fenBefore : "";
  useEffect(() => { if (triedFen) setTryReady(triedFen); }, [triedFen]);
  const liveBoardFen = forkArrows?.fen ?? lineFen ?? previewFen ?? explorationFen ?? currentMove?.fenAfter ?? currentFen;

  // Resigned game: at the last move, 200 ms after it is placed, the resigning side's king is laid down; the sound of the impact falls at the end of its fall.
  const fallenKing = useMemo(
    () => resignedKingSquare(result.game.headers, result.moves.at(-1)?.san, result.game.positions[result.moves.length]),
    [result],
  );
  const atResignation = fallenKing !== null && index === result.moves.length && liveBoardFen === gameFen;
  const [kingDownFor, setKingDownFor] = useState<object | null>(null);
  const kingDown = atResignation && kingDownFor === positionKey;
  const playBoardSoundRef = useRef(playBoardSound);
  useLayoutEffect(() => { playBoardSoundRef.current = playBoardSound; });
  useEffect(() => {
    if (!atResignation || kingDownFor === positionKey) return;
    const timer = window.setTimeout(() => {
      setKingDownFor(positionKey);
      playBoardSoundRef.current("resign");
    }, 200);
    return () => window.clearTimeout(timer);
  }, [atResignation, kingDownFor, positionKey]);
  // Open Stockfish variation or free exploration: ‹ › browse the variation, “Reprise” (or Backspace) returns to the game.
  const { shownLine, inVariation, variationTrail, lineStrip, explorationStrip } = variationView({ candidates, exploration, previewPly, explorationReplay, mobile });
  const controlsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!inVariation) return;
    const onKey = (event: KeyboardEvent) => pressShortcut(event, controlsRef.current);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inVariation]);

  useEffect(() => {
    clearAnnotations();
  }, [positionKey, clearAnnotations]);

  const lineCaptured = useMemo(() => {
    const played = lineFen && candidates.selectedLine ? candidates.selectedLine.pv.slice(0, candidates.ply) : [];
    // A variation of the explored position adds to what the moves played on the board have taken.
    if (explored) return capturedAfter(exploration.captured ?? mainLineCaptured, (replayLine(candidates.fen, played) ?? []).map((move) => ({ fenBefore: move.before, to: move.to, color: move.color })));
    return getCapturedPieces(result, Math.max(0, index - 1), played);
  }, [result, index, lineFen, candidates.fen, candidates.selectedLine, candidates.ply, explored, exploration.captured, mainLineCaptured]);
  const previewCaptured = useMemo(
    () => previewPly !== null ? getCapturedPieces(result, index, [...exploration.moves.map((move) => move.uci), ...explorationLine!.pv.slice(0, previewPly)]) : null,
    [result, index, exploration.moves, explorationLine, previewPly],
  );
  const displayedCaptured = lineFen ? lineCaptured : previewCaptured ?? exploration.captured ?? mainLineCaptured;

  const displayedEvaluation = useMemo(() => {
    // Variation open: the bar follows the displayed position, as in the Position view.
    if (lineFen && candidates.whiteEval !== undefined) return candidates.whiteEval;
    if (explorationFen && lastExplorationMove?.evalAfter) return whitePovScore(lastExplorationMove.evalAfter.scoreCp, explorationFen);
    // Starting position: the side to move's advantage returned by Stockfish (~+0.3) is only an artefact, equality is shown.
    if (index === 0) return 0;
    return result.evaluationsWhitePov[index];
  }, [lineFen, candidates.whiteEval, explorationFen, lastExplorationMove, result, index]);
  const opening = useOpeningMatch(result.moves);
  const lastTheoryPly = opening?.lastTheoryPly ?? 0;
  // The verdict of the game's analysis is authoritative: the live computation of the variations does not revise it.
  const shownClass = (shown: ReviewMove) => displayClassification(shown, shown.ply <= lastTheoryPly);
  const currentClass = currentMove ? shownClass(currentMove) : null;

  const orientation = playerColor === "b" ? "black" : "white";
  const reaction = useGalahadLife(result, index, playerColor, displayedEvaluation, inVariation);
  // At the move that leaves theory, Galahad names the opening and the known moves. Under a mistake by the player, he names the motif that the best move exploited, then the one it offered the opponent.
  const { language } = useI18n();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `language`: the notes are written in the active language.
  const motif = useMemo(() => {
    if (!currentMove) return null;
    const theory = opening && currentMove.ply === opening.lastTheoryPly + 1 ? theoryExitNote(opening, currentMove.color === playerColor) : null;
    const mine = currentMove.color === playerColor;
    const faulty = currentClass === "inaccuracy" || currentClass === "mistake" || currentClass === "blunder";
    const at = result.moves.indexOf(currentMove);
    const principle = mine ? openingPrincipleNote(result.moves, at, faulty) ?? endgamePrincipleNote(result.moves, at, faulty) : null;
    const fault = mine && (currentClass === "mistake" || currentClass === "blunder" || currentClass === "miss") ? [onlyDefense(currentMove) ? null : motifNote(currentMove), punishNote(currentMove)] : [];
    const notes = [theory, principle, ...fault].filter(Boolean);
    // A move without reproach and without other remark: sometimes a tip, linked to that move.
    if (!notes.length && mine && !faulty) notes.push(adviceFor(currentMove.fenBefore, currentMove.uci));
    return notes.filter(Boolean).join(" ") || null;
  }, [currentMove, currentClass, playerColor, opening, result.moves, language]);
  const pieces = boardPiecesForTheme(settings.pieceTheme);

  const { coachInfo, coachScrubbing, coachFresh } = useReviewCoach({
    silenced: blind, index, depth, moves: result.moves, currentMove, playerColor,
    candidates, exploration, explorationLine, previewPly,
  });

  /** `silent`: the sound waits for the press to be confirmed (finger lifted without scrolling the move strip). */
  function goTo(ply: number, silent = false) {
    ply = clampReviewPly(ply, result.moves.length);
    setIndex(ply);
    setFound(null);
    pendingMoveSound.current = silent ? null : ply;
  }
  const moveSoundKind = (ply: number) => (ply > 0 ? soundKindForMove(result.moves[ply - 1].san) : "move");
  // The sound goes with the piece being placed, not at the click: the board places pieces in a render that follows that of the
  // new move, hence the deferred task. Image and sound land together.
  const pendingMoveSound = useRef<number | null>(null);
  useEffect(() => {
    if (pendingMoveSound.current !== index) return;
    pendingMoveSound.current = null;
    const kind = moveSoundKind(index);
    // No cancellation at the next render: when moves scroll fast (arrow held, button held down), the
    // next render arrives before the task has run and used to suppress the sound of every move but the last.
    window.setTimeout(() => playBoardSound(kind), 0);
  }, [index, result, playBoardSound]);

  const { canContinue, continueLine, endArrows } = useReviewContinuation({
    candidates, exploration, explorationPly, setExplorationPly, explorationReplay, previewPly, previewFen, extendExploration, masked: guessMasked, depth, count: lineCount,
  });
  // Hiding the moves again starts from the game position: a move already tried would reveal them at once.
  const toggleGuess = () => { if (!guessMode) { exploration.reset(); setFound(null); } setGuessMode((prev) => !prev); };
  const { swipeTo, backBlocked, leaveVariation } = useReviewNavigation({
    candidates, gameLines, exploration, explorationPly, setExplorationPly,
    explorationReplayLength: explorationReplay?.moves.length ?? 0, continueLine, branchOrigin, shownLine, inVariation, lineFen,
    index, moveCount: result.moves.length, firstPly, goTo, toggleGuess,
  });

  const { setMoveStrip, handleStripScroll } = useMoveStripScroll({ index, locked: guessMasked, moveCount: result.moves.length, goTo, playMoveSound: (ply) => playBoardSound(moveSoundKind(ply)) });

  // Outline of the last move played (origin and arrival squares), colour according to the side that has just played.
  // Depends only on the highlighted move: the automatic selection of line 1 (variations arrived) does not redraw the board.
  let lastMoveUci: string | undefined;
  if (forkArrows) {
    lastMoveUci = forkArrows.uci;
  } else if (lineFen) {
    const line = candidates.selectedLine;
    // Variation: last move replayed; at the start of the variation, it is the move preceding the selected move (in an exploration, the last move played).
    lastMoveUci = line && candidates.ply > 0 ? line.pv[Math.min(candidates.ply, line.pv.length) - 1] : explored ? lastExplorationMove?.uci : result.moves[index - 2]?.uci;
  } else if (previewPly !== null && previewPly > 0) {
    lastMoveUci = explorationLine!.pv[previewPly - 1];
  } else if (explorationFen) {
    lastMoveUci = lastExplorationMove?.uci;
  } else {
    lastMoveUci = currentMove?.uci;
  }
  const boardSquareStyles = useMemo(() => mergeSquareStyles(
    mergeSquareStyles(
      checkSquareStyles(liveBoardFen),
      // “Tournoi” theme: the last move's squares take the colour of the move's badge (main game only).
      lastMoveSquareStyles(lastMoveFromFen(liveBoardFen, lastMoveUci), (settings.appTheme === "sienne" || settings.appTheme === "clair") && !blind && !explorationFen && !lineFen && lastMoveUci === currentMove?.uci ? currentClass : null),
    ),
    interactionSquareStyles(annotatedSquares, exploration.selectedSquare, exploration.legalTargets, exploration.captureTargets),
  ), [liveBoardFen, lastMoveUci, annotatedSquares, exploration.selectedSquare, exploration.legalTargets, exploration.captureTargets, settings.appTheme, blind, explorationFen, lineFen, currentMove?.uci, currentClass]);

  // Clocks read from the PGN (%clk comments), checked against the analysed moves. During a variation, the
  // times stay those of the game position (before the selected move): a variation has no clock.
  const clockInspection = useMemo(() => inspectClocks(pgn, result.game.moves, result.game.headers), [pgn, result]);
  const clockPlies = lineFen && !explored ? Math.max(0, index - 1) : index;
  // Without usable clocks, a greyed “--:--” explains why (tooltip) instead of silently disappearing.
  const clockLabel = (color: "w" | "b") => {
    const seconds = clockInspection.clocks ? clockAfterPlies(clockInspection.clocks, clockPlies, color) : null;
    return seconds === null ? "--:--" : formatClock(seconds);
  };
  const clockNote = clockInspection.status !== "ok" ? clockInspection.detail : undefined;

  // Critical moves and tactical motifs of the tracked player, summarised in the Summary tab.
  const moveStats = useMemo(() => {
    const personalMoves = result.moves.filter((move) => move.color === playerColor);
    return {
      criticalCount: personalMoves.filter(
        (move) =>
          ["blunder", "mistake", "inaccuracy"].includes(move.classification) ||
          getTacticalMotifs(move).some((motif) => motif.type === "missed-mate"),
      ).length,
      tacticalCount: personalMoves.reduce((total, move) => total + getTacticalMotifs(move).length, 0),
    };
  }, [result, playerColor]);

  const playerProfile = (color: "w" | "b") => (
    <ReviewPlayerProfile
      name={color === "w" ? whitePlayer : blackPlayer}
      rating={result.game.headers[color === "w" ? "WhiteElo" : "BlackElo"]}
      color={color}
      captured={displayedCaptured}
      clock={clockLabel(color)}
      clockNote={clockNote}
    />
  );


  // Memoised board: renders that change neither the position nor the highlights (comment being written,
  // Galahad's deferred computation, tabs) do not redraw it. Gestures go through an always up-to-date reference.
  const onExploredLine = explored !== null;
  const boardActions = useRef({ exploration, clearAnnotations, toggleSquareAnnotation, candidates, onExploredLine });
  useLayoutEffect(() => {
    boardActions.current = { exploration, clearAnnotations, toggleSquareAnnotation, candidates, onExploredLine };
  });
  const stuckPieceKey = useStuckPieceGuard();
  const pieceDroppedAt = useRef(-Infinity);
  const dropPiece = useMemo(() => withPieceReturn<{ sourceSquare: string; targetSquare: string | null }>(({ sourceSquare, targetSquare }) => {
    pieceDroppedAt.current = performance.now();
    if (targetSquare === null) return false;
    // Variation open: playing its next move by hand amounts to pressing › (the variation stays browsable).
    const { candidates: lines, exploration: explore, onExploredLine: explored } = boardActions.current;
    const next = lines.selected !== null ? lines.lines[lines.selected]?.pv[lines.ply] : undefined;
    if (next && (explored || explore.moves.length === 0) && next.startsWith(`${sourceSquare}${targetSquare}`)) {
      lines.showLine(lines.selected!, lines.ply + 1);
      return true;
    }
    return explore.handleDrop(sourceSquare, targetSquare);
  }), []);
  // The piece slides when advancing or going back a single move. Jump of several moves, fast navigation (held key,
  // chained clicks) or piece dropped by hand: the position is placed right away, without waiting for the animation.
  // Placing a position without animation while an animation is running leaves react-chessboard with pieces still
  // offset towards their old square (display no longer matching the move): the board is then remounted (`epoch`).
  const lastBoard = useRef({ fen: liveBoardFen, at: -Infinity, animate: false, epoch: 0 });
  const { animate: animateBoard, epoch: boardEpoch } = useMemo(() => {
    lastBoard.current = nextBoardStep(lastBoard.current, liveBoardFen, performance.now(), {
      measurable: boardIsMeasurable("review"), droppedAt: pieceDroppedAt.current, quickMs: BOARD_QUICK_STEP_MS, animationMs: BOARD_STEP_ANIMATION_MS + 100,
    });
    return lastBoard.current;
  }, [liveBoardFen]);
  const forkShown = forkArrows !== null;
  const chessboard = useMemo(() => (
    <Chessboard key={`${stuckPieceKey}-${boardEpoch}`} options={{
      ...BASE_BOARD_OPTIONS, id: "review",
      pieces,
      position: liveBoardFen,
      boardOrientation: orientation,
      allowDragging: !forkShown && previewPly === null,
      allowDragOffBoard: false,
      onPieceDrag: ({ square }) => { if (square) boardActions.current.exploration.showLegalMoves(square); },
      onPieceDrop: dropPiece,
      showAnimations: animateBoard,
      animationDurationInMs: BOARD_STEP_ANIMATION_MS,
      onSquareClick: ({ square }) => {
        if (forkShown) return;
        boardActions.current.clearAnnotations();
        boardActions.current.exploration.handleSquareClick(square);
      },
      onSquareRightClick: ({ square }) => boardActions.current.toggleSquareAnnotation(square),
      squareStyles: boardSquareStyles,
    }} />
  ), [stuckPieceKey, boardEpoch, pieces, liveBoardFen, animateBoard, orientation, forkShown, previewPly, boardSquareStyles, dropPiece]);
  // The review opens on the move aimed on the curve: the button says so instead of a bare "Start".
  // What surrounds Galahad's comment (motif, badge, reaction…) follows the move at once, the comment one render later: for that frame, it keeps what matches the comment still shown.
  const bubbleAround = { reaction: blind || skipOpponent ? null : reaction, silent: skipOpponent && !lastExplorationMove, delta: lastExplorationMove || blind ? null : reaction.delta, badge: lastExplorationMove || blind ? null : currentClass, motif: lastExplorationMove || blind ? null : motif, tablebase: lastExplorationMove || blind ? null : { fen: reviewPositionFen, playedUci: currentMove?.uci ?? null } };
  const bubbleAroundRef = useRef(bubbleAround);
  if (coachFresh) bubbleAroundRef.current = bubbleAround;
  const around = bubbleAroundRef.current;
  // Galahad holds his slot: a comment, the typing dots, the idle avatar before the first move, or the invitation to play.
  const coachShown = blind || (coachInfo !== null && !coachScrubbing) || coachScrubbing || currentMove === null || !coachInfo && !coachFresh;
  const startLabel = currentMove ? tr("rv.startReviewAt", { move: `${currentMove.moveNumber}${currentMove.color === "w" ? "." : "…"} ${L(frenchSan(currentMove.san), currentMove.san)}` }) : tr("rv.startReview");
  if (mobile && !started) {
    return (
      <section className="review-intro" aria-label={tr("rv.gameSummary")}>
        <ReviewSummaryBlock
          result={result}
          index={index}
          whiteName={whitePlayer}
          blackName={blackPlayer}
          playerColor={playerColor}
          stats={moveStats}
          caption={tr("rv.captionMobile")}
          onSelect={(ply) => { goTo(ply); setStarted(true); }}
          deferSelect
          onAim={(ply) => goTo(ply, true)}
        />
        <button type="button" className="primary-button" title={currentMove ? startLabel : tr("rv.startReviewTitle")} onClick={() => setStarted(true)}><Play size={16} aria-hidden="true" />{startLabel}</button>
      </section>
    );
  }
  return (
    <section className={`review-layout highlights-mode game-review-layout review-tab-${inspectorTab}${mobile ? " review-spare" : ""}`}>
      <section className="game-review-highlights" aria-label={tr("rv.gameReview")}>
        <BoardWorkspace
          orientation={orientation}
          evaluation={displayedEvaluation}
          computing={candidates.computing}
          masked={blind}
          top={playerProfile(orientation === "black" ? "w" : "b")}
          bottom={playerProfile(orientation === "black" ? "b" : "w")}
          board={<>
              <div className="review-board-swipe">
              {chessboard}
              {fallenKing && <style>{`.review-board-swipe [data-square="${fallenKing}"] [data-piece="${result.game.headers.Result === "1-0" ? "bK" : "wK"}"] > * { transition: transform ${RESIGN_FALL_MS}ms cubic-bezier(.5, 0, .9, .5);${kingDown ? " transform: rotate(90deg);" : ""} }`}</style>}
              </div>
              <ReviewBoardOverlays
                showArrows={settings.showArrows}
                showBestArrows={lastExplorationMove ? !quietTry : !quietOpponent}
                orientation={orientation}
                pieces={pieces}
                boardFen={liveBoardFen}
                currentMove={currentMove}
                currentClass={currentClass}
                playerColor={playerColor}
                guessMasked={guessMasked}
                blind={blind}
                forkArrows={forkArrows}
                candidates={candidates}
                exploration={exploration}
                tried={tried}
                lineFen={lineFen}
                previewPly={previewPly}
                previewMove={previewMove}
                previewArrow={previewArrow}
                lineCount={lineCount}
                resignedKing={kingDown ? fallenKing : null}
                endArrows={endArrows}
              />
          </>}
          inspector={
          <aside className="review-live-inspector">
            {mobile && (() => {
              const tip = nextTip(seenTips, { ply: index, lastDismissPly: lastTipPly });
              return tip && <GestureHint key={tip} tip={tip} onDismiss={() => dismissTip(tip)} />;
            })()}
            {!mobile && <div className="review-inspector-bar">
              <InspectorTabs label={tr("rv.infoTabs")} value={inspectorTab} onChange={setInspectorTab} tabs={[{ id: "coup", label: tr("rv.tabMove") }, { id: "bilan", label: tr("nav.summary") }]} />
            </div>}
            {busy && <AnalysisProgress progress={analysisProgress} onStop={onStopAnalysis} />}
            {analysisError && <p className="review-inspector-error" role="alert">{analysisError}</p>}
            {!mobile && noteDialogPly !== null && <MoveNoteDialog gameId={gameId} ply={noteDialogPly} label={noteDialogPly ? noteLabel : L("Ma note sur la partie", "My note on this game")} onClose={() => setNoteDialogPly(null)} />}
            {mobile && noteSheet && <MoveNoteSheet label={tr("rv.moveNote")} style={noteTop === null ? undefined : { top: noteTop }} onClose={() => setNoteSheet(false)}>
              <MoveNote gameId={gameId} ply={index} label={noteLabel} startEditing onDone={() => setNoteSheet(false)} />
            </MoveNoteSheet>}
            {moveTab && <>
            <ReviewNavControls
              onLeave={leaveVariation}
              moves={result.moves}
              index={index}
              firstPly={firstPly}
              currentMove={currentMove}
              hiddenFrom={hiddenFrom}
              candidates={candidates}
              exploration={exploration}
              explorationPly={explorationPly}
              explorationReplayLength={explorationReplay?.moves.length ?? 0}
              lineLength={shownLine ? shownLine.pv.length : null}
              lineStrip={lineStrip}
              explorationStrip={explorationStrip}
              inVariation={inVariation}
              backBlocked={backBlocked}
              canContinue={canContinue}
              controlsRef={controlsRef}
              step={(step, held) => swipeTo.current(step, held)}
              shownClass={shownClass}
              setMoveStrip={setMoveStrip}
              onStripScroll={handleStripScroll}
              onSelectPly={(ply) => goTo(ply)}
              onNote={mobile && !guessMasked ? { open: () => { setNoteSheet(true); dismissTip("note"); }, has: (ply) => noted.has(ply) } : undefined}
            />
            {!mobile && <LiveEngineBar guessMode={guessMode} hint={lineFen !== null ? tr("rv.leaveLineHint") : null} disabled={lineFen !== null} depth={depth} onToggleGuess={toggleGuess} />}
            </>}
            {moveTab && <div className="inspector-tab-content inspector-coach-tab">
              <ReviewMoveList moves={listedMoves} index={index} unjudgedFrom={hiddenFrom} variationTrail={variationTrail} tab={inspectorTab} shownClass={shownClass} noted={noted} onSelect={(ply) => { if (inVariation && ply === index) leaveVariation(); else goTo(ply); }} onLeave={leaveVariation} />
              {/* Stays available in a variation: the note attaches to the game move from which the variation starts (its label names it). */}
              {!mobile && !guessMasked && inspectorTab === "coup" && <MoveNote gameId={gameId} ply={index} label={noteLabel} onEdit={() => setNoteDialogPly(index)} />}
              {(currentMove || explored) && !guessMasked && !exploredOver && <CandidateExplorer fen={candidates.fen} candidates={candidates} playedUci={explored ? null : currentMove?.uci} playedClass={currentClass} ranked={explored !== null} idle={!explored && quietOpponent} onBeforeStart={explored ? candidates.exitLine : undefined} onAfterEnd={continueLine} />}
              {/* One element for the comment, the typing dots while scrolling and the idle Galahad before the first move: the avatar is never remounted (no flash between move 0 and move 1). */}
              {inspectorTab === "coup" && coachShown && <LifeReactionContext.Provider value={blind ? null : around.reaction}><TermOpenContext.Provider value={onTermOpen}><PositionCoach info={coachScrubbing || blind ? null : coachInfo} prompt={guessMasked ? tr("rv.guessPrompt") : blind ? tr("rv.blindPlayed") : null} silent={around.silent} thinking={!blind && (coachInfo && !coachScrubbing ? candidates.loading : coachScrubbing || currentMove !== null)} idle={currentMove === null} delta={around.delta} muteWhileHeld coachStyle={settings.coachStyle} white={playerColor === "w"} badge={around.badge} motif={around.motif} tablebase={around.tablebase} /></TermOpenContext.Provider></LifeReactionContext.Provider>}
              {/* Without a comment, Galahad's slot stays: otherwise the move list rises under the finger and a click lands on another move. */}
              {!mobile && inspectorTab === "coup" && !coachShown && <div className="coach-chat position-coach coach-slot-empty" aria-hidden="true" />}
            </div>}
            {inspectorTab === "bilan" && <div className="inspector-tab-content inspector-summary-tab">
              <ReviewSummaryBlock
                result={result}
                index={index}
                whiteName={whitePlayer}
                blackName={blackPlayer}
                playerColor={playerColor}
                stats={moveStats}
                caption={tr("rv.captionChart")}
                onSelect={goTo}
              />
              <MoveNote gameId={gameId} ply={0} label={L("Ma note sur la partie", "My note on this game")} onEdit={mobile ? undefined : () => setNoteDialogPly(0)} />
              <button type="button" className="summary-export" onClick={() => void downloadTextFile(`${whitePlayer}-${blackPlayer}-${tr("rv.exportSuffix")}.pgn`.replace(/[^\w.-]+/g, "_"), annotatedPgn(result, gameId ? notes.games[gameId]?.plies : undefined), "application/x-chess-pgn").catch(() => undefined)}>{tr("rv.exportPgn")}</button>

            </div>}
          </aside>
          }
        />
      </section>
    </section>
  );
}
