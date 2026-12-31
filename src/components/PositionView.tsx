import "../styles/views/lazy.css";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { Chess } from "chess.js";
import { soundKindForMove, type BoardSoundKind } from "../lib/boardSound";
import { matedKingSquare } from "../lib/exerciseSequence";
import { useMateReaction } from "../hooks/useMateReaction";
import { LifeReactionContext } from "./review/GalahadReactions";
import { ARROW_COLORS, checkSquareStyles, interactionSquareStyles, mergeSquareStyles, threatSquareStyles } from "../lib/lastMove";
import { nextLineArrow } from "../lib/lineArrow";
import { useLineEndMoves } from "../hooks/useLineEndMoves";
import type { PromotionPiece } from "../lib/promotion";
import { X, Eraser, Undo2, FlipHorizontal2, RotateCcw, Save, Trash2, Crown, MoreHorizontal, Copy, Check, ClipboardPaste } from "lucide-react";
import { Chessboard, ChessboardProvider, SparePiece, type ChessboardOptions } from "react-chessboard";
import CandidateExplorer from "./review/CandidateExplorer";
import LineNavBar from "./review/LineNavBar";
import BoardWorkspace from "./review/BoardWorkspace";
import PositionCatalog from "./PositionCatalog";
import { PositionMoveStrip } from "./PositionMoveStrip";
import { useLineVerdicts } from "../hooks/useLineVerdicts";
import { MoveStripBar } from "./MoveStrip";
import { usePositionOpening, useTheoryPlies } from "../lib/useOpeningMatch";
import { displayClassification } from "../lib/reviewFormat";
import { addPosition, loadPositions, removePosition, restorePosition, updatePosition, type SavedPosition } from "../lib/positionCatalog";
import UndoToast from "./UndoToast";
import { useCandidateLines } from "../hooks/useCandidateLines";
import { useMoveInput } from "../hooks/useMoveInput";
import { useSquareAnnotations } from "../hooks/useSquareAnnotations";
import { ReviewPlayerProfile } from "./board/ReviewPlayerProfile";
import { capturedPiecesFromFen } from "../lib/captured";
import { useModeSlide } from "../hooks/useModeSlide";
import KeyCap from "./KeyCap";
import PopupMenu from "./PopupMenu";
import { usePositionKeys, type JumpSteps } from "./usePositionKeys";
import { linePgn, parsePastedLine } from "../lib/linePgn";
import ConfirmDialog from "./ConfirmDialog";
import { positionsBeforeLeaving, usePositionHistory } from "./usePositionHistory";

/** Mac: ⌥ (Option) and ⌘ (Command); elsewhere Alt and Ctrl. Ctrl + click acts as right click there, hence ⌘ in the tip. */
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
const ALT_KEY = IS_MAC ? "⌥" : "Alt";
const CTRL_KEY = IS_MAC ? "⌘" : "Ctrl";
import InspectorTabs from "./InspectorTabs";
import { useIsMobile } from "../lib/mobile";
import PositionCoach, { usePositionCoach, useReferenceEval } from "./PositionCoach";
import DrawnArrows, { HIDDEN_LIBRARY_ARROWS } from "./board/DrawnArrows";
import { BestMovesArrows, VerdictBadge } from "./review/BoardOverlays";
import PromotionPicker from "./board/PromotionPicker";
import { BASE_BOARD_OPTIONS, boardIsMeasurable } from "../lib/boardTheme";
import SquareKeys from "./board/SquareKeys";
import { boardPiecesForTheme } from "../lib/boardPieces";
import { useSettings } from "../hooks/useSettings";
import { useI18n } from "../hooks/useI18n";
import { EMPTY_FEN, START_FEN, availableCastling, buildFen, clearBoard, parseFenParts, setPiece, type FenParts } from "../lib/fenEditor";
import { withPieceReturn } from "../lib/pieceReturn";
import { positionSession, moveKey, playsInto, savePositionSession } from "../lib/positionSession";
import { fenPositionKey } from "../lib/openings";
import PieceRing from "./PieceRing";
import { CASTLING_RIGHTS, ERASE_TOOL, PALETTE, parseFen, ringLayout, ringOffset } from "./positionEditorData";

/** Alt+drag (copy): the original stays visible; constant so as not to re-render the 64 squares at every render. */
const COPY_DRAG_GHOST = { opacity: 1 };

type PositionViewProps = {
  depth: number;
  playBoardSound: (kind?: BoardSoundKind) => void;
};

/** Last state of the editor (shared with `openPositionSession`, which prepares it from other screens). */
const session = positionSession;

/** Editor and Stockfish analysis of an isolated position: pieces placed by hand or pasted FEN, three best variations. */
export default function PositionView({ depth, playBoardSound }: PositionViewProps) {
  const { pieceTheme, bestLines, opponentMoves: commentsOpponent, showArrows } = useSettings();
  const { t, language } = useI18n();
  const [text, setText] = useState(session.text);
  const [flipped, setFlipped] = useState(session.flipped);
  const [tool, setTool] = useState<string | null>(session.tool);
  /** Last piece placed (FEN letter): Ctrl+click places a copy again. */
  const [lastPiece, setLastPiece] = useState(session.lastPiece);
  // react-chessboard does not pass on the mouse event: the keys held at the moment of pressing are remembered.
  const pressed = useRef({ alt: false, ctrl: false });
  // Stockfish only computes on request: each piece placed would otherwise restart an analysis.
  const [analysisOn, setAnalysing] = useState(session.analysing);
  const [squareSize, setSquareSize] = useState(0);
  const [view, setView] = useState(session.view);
  const [positions, setPositions] = useState(loadPositions);
  const [undoPosition, setUndoPosition] = useState<{ item: SavedPosition; index: number } | null>(null);
  const dismissUndoPosition = useCallback(() => setUndoPosition(null), []);
  const [loadedId, setLoadedId] = useState(session.loadedId);
  // Position opened from the catalogue: it is played (legal moves) instead of edited.
  const [playing, setPlaying] = useState(session.playing);
  /** Last move played on the board (outside variations), commented by Galahad as long as the displayed position is the one after that move. */
  const [lastPlayed, setLastPlayed] = useState<{ fenBefore: string; fenAfter: string; uci: string } | null>(null);
  /** Position reached by the last move played by hand along a variation (`lastPlayed` covers a move played outside them). */
  const [handFen, setHandFen] = useState<string | null>(null);
  // Analysis, variations and Galahad exist only in exploration; editing only places pieces.
  const analysing = analysisOn && playing;
  Object.assign(session, { text, flipped, tool, lastPiece, analysing: analysisOn, loadedId, playing, view });
  const loaded = positions.find((item) => item.id === loadedId);
  // Ring of pieces (P key) centred on the cursor: the pieces are slid directly onto the board.
  const [ring, setRing] = useState<{ x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `language`: the error message changes with the language.
  const parsed = useMemo(() => parseFen(text), [text, language]);
  const fen = "fen" in parsed ? parsed.fen : null;
  const parts = useMemo(() => parseFenParts(text), [text]);
  const pieces = useMemo(() => boardPiecesForTheme(pieceTheme), [pieceTheme]);

  const candidates = useCandidateLines({ fen: fen ?? START_FEN, depth, enabled: fen !== null && analysing, resetKey: fen, playBoardSound, count: bestLines });
  const { history, setHistory, redoState, setRedo, redo, moveLine, jumpTo } = usePositionHistory({ fen, playing, exitLine: candidates.exitLine, setText, initial: session.history, initialRedo: session.redo });
  Object.assign(session, { history, redo: redoState });
  // Once that position is left, a variation that goes through it again is browsed, not played.
  useEffect(() => setHandFen((old) => (old === candidates.lineFen ? old : null)), [candidates.lineFen]);
  // Verdicts of the moves judged on the board: the table keeps their badge once the move is passed.
  const [verdicts, setVerdicts] = useState(session.verdicts);
  Object.assign(session, { verdicts });
  useEffect(savePositionSession, [text, flipped, playing, analysisOn, loadedId, history, redoState, verdicts]);
  // A position being edited (without a king, for example) stays displayed even if it cannot be analysed.
  const shownFen = candidates.lineFen ?? fen ?? (parts ? buildFen(parts) : START_FEN);
  // Scores always from White's point of view (“+”: White is better), whatever the side to move or the board orientation.
  const whiteEvaluation = fen && analysing ? candidates.whiteEval : undefined;
  const orientation = flipped ? "black" : "white";
  /** Side shown at the top of the board; captured pieces are deduced from the position (exploration only: in editing, the position is free). */
  const topColor = flipped ? "w" : "b";
  /** The player sits at the bottom of the board: Galahad keeps that side whoever is to move. */
  const playerColor = flipped ? "b" : "w";
  const shownCaptured = useMemo(() => (playing ? capturedPiecesFromFen(shownFen) : { w: [], b: [] }), [shownFen, playing]);
  const playedNow = analysing && playing && lastPlayed && lastPlayed.fenAfter === fen && (candidates.selected === null || candidates.ply === 0) ? lastPlayed : null;
  const reference = useReferenceEval(playedNow?.fenBefore ?? null, depth);
  // A move of the other side is commented as the opponent's, as in the Review.
  const commented = useMemo(() => playedNow && { ...playedNow, byOpponent: playedNow.fenBefore.split(" ")[1] !== playerColor }, [playedNow, playerColor]);
  const coachInfo = usePositionCoach({
    reference,
    fen: analysing && fen ? fen : "",
    lines: analysing && fen ? candidates.lines : [],
    selected: candidates.selected,
    ply: candidates.ply,
    played: commented,
    playerColor,
  });
  // Square of the mated king of the displayed position (“#” badge like the Review's verdicts).
  const matedKing = useMemo(() => matedKingSquare(shownFen), [shownFen]);
  const mateReaction = useMateReaction(Boolean(matedKing) && playing, shownFen, playerColor);

  const editable = !candidates.lineFen;
  const current: FenParts = parts ?? parseFenParts(EMPTY_FEN)!;
  const update = (next: FenParts) => setText(buildFen(next));
  const place = (square: string, letter: string, base: FenParts = current) => {
    update(setPiece(base, square, letter));
    setLastPiece(letter);
    playBoardSound("move");
  };
  const toolLetter = PALETTE.find((item) => item.key === tool)?.letter ?? null;
  // A tool chosen in the palette stays active (as on lichess / chess.com); the “P” ring's tool is used only once.
  const toolFromRing = useRef(false);
  const chooseTool = (key: string) => { toolFromRing.current = false; setTool(tool === key ? null : key); };
  // Touch: react-chessboard's mouse sensor (no activation distance) takes the mousedown emulated after a tap, and the
  // palette piece swallows the click. The tap is read from the touch itself, which cancels the emulated mouse events.
  const paletteTouch = useRef({ x: 0, y: 0 });
  // Galahad is optional in exploration (a setting specific to Position, off by default): enabling it also starts the analysis.
  const [galahad, setGalahadState] = useState(() => { try { return localStorage.getItem("chessgraal-position-galahad-v1") !== "0"; } catch { return true; } });
  const setGalahad = (on: boolean) => {
    setGalahadState(on);
    try { localStorage.setItem("chessgraal-position-galahad-v1", on ? "1" : "0"); } catch { /* stockage indisponible */ }
    if (on) setAnalysing(true);
  };
  // Mobile: Galahad above the board, the variations below (as in the Review).
  const mobile = useIsMobile();
  const layoutRef = useRef<HTMLElement>(null);
  useModeSlide(layoutRef, !mobile ? "desktop" : view === "catalogue" ? "catalogue" : playing ? "explore" : "edit");
  // Variation open (click on a line): as in the Review, no more arrows of the best moves, only the variation's next move.
  const inVariant = candidates.lineFen !== null && candidates.selected !== null;
  /** Phone: it is Galahad who announces the opening (at the head of his bubble), not one more line under the board. */
  const coachShown = galahad && analysing;
  const openingByCoach = mobile && coachShown;
  // Stockfish's best lines (“Lignes Stockfish” setting): their first move as arrows (decreasing thickness), outside an open variation.
  const rootArrows = useMemo(
    () => (analysing && fen && !inVariant ? candidates.lines.slice(0, Math.min(bestLines, candidates.extraFrom)).flatMap((line, rank) => (line.pv[0] ? [{ uci: line.pv[0], rank }] : [])) : []),
    [analysing, fen, inVariant, candidates.lines, candidates.extraFrom, bestLines],
  );
  // “Arrows” turned off: none of the engine's arrows is drawn, as in the Review.
  const listedArrows = showArrows ? rootArrows : [];
  // Hovering a variation card always shows its first move, including with the arrows turned off or a line beyond their count.
  const hoveredUci = candidates.hovered !== null && !inVariant && analysing ? candidates.lines[candidates.hovered]?.pv[0] : undefined;
  const hoverArrow = hoveredUci && candidates.hovered !== null && !listedArrows.some((arrow) => arrow.uci === hoveredUci) ? { uci: hoveredUci, rank: candidates.hovered } : null;
  const variantTotal = candidates.selectedLine?.pv.length ?? 0;
  const leaveVariant = () => candidates.exitLine();
  // Side to move at the start of the variations: its arrows have its colour (ARROW_COLORS, as in the Review), the opponent's replies have the other.
  const rootSide = (fen ?? START_FEN).split(" ")[1] === "b" ? "b" : "w";
  const lineArrow = inVariant ? nextLineArrow(candidates.selectedLine?.pv, candidates.ply, rootSide) : null;
  // End of the open variation: nothing follows in it, so the engine's best move from that position is shown (played by hand, it carries on the game).
  const lineEndFen = inVariant && candidates.selectedLine && candidates.ply >= candidates.selectedLine.pv.length ? candidates.lineFen : null;
  // As many arrows as the “Lignes Stockfish” setting asks for, like the position's own arrows.
  const lineEndMoves = useLineEndMoves(lineEndFen, depth, bestLines).map((line) => line.pv[0]);
  const lineEndSide = lineEndFen?.split(" ")[1] === "b" ? "b" : "w";
  // “Next” past the last known move carries on with the engine's best one, once computed: line 1 of the position, or of the end of the open variation.
  const canContinue = inVariant ? lineEndMoves.length > 0 : analysing && redo.length === 0 && Boolean(candidates.lines[0]?.pv.length);
  const continueFrom = useRef<string | null>(null);
  const continueLine = () => {
    if (!canContinue) return;
    if (!inVariant) { candidates.showLine(candidates.selected ?? 0, 1); return; }
    // The end of the variation becomes the position, then its line 1 is opened (effect below).
    continueFrom.current = lineEndFen;
    candidates.exitLine();
    setHistory((past) => [...past, ...positionsBeforeLeaving(fen!, candidates.lineFens, candidates.ply - 1)]);
    setText(lineEndFen!);
  };
  useEffect(() => {
    if (!fen || continueFrom.current !== fen || candidates.lines.length === 0) return;
    continueFrom.current = null;
    candidates.showLine(0, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showLine reads the lines of this render.
  }, [fen, candidates.lines]);
  const possibleCastling = availableCastling(current.board);

  // The piece dragged from the palette must be the size of a board square: the board is measured for the CSS.
  useEffect(() => {
    const board = document.getElementById("position-board");
    if (!board || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { const width = board.getBoundingClientRect().width; if (width > 0) setSquareSize(width / 8); });
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  // We play from the displayed position: that of the variation if one is open.
  const baseFen = candidates.lineFen ?? fen;

  /** Plays a legal move from the displayed position; false if the move is illegal. */
  const playMove = (from: string, to: string, promotion?: PromotionPiece) => {
    if (!baseFen) return false;
    try {
      const chess = new Chess(baseFen);
      const move = chess.move({ from, to, promotion: promotion ?? "q" });
      const { selected, selectedLine, ply, lines, showLine, exitLine } = candidates;
      const uci = move.from + move.to + (move.promotion ?? "");
      // The move played follows a variation (the open one, or one of the three at the first move): it is continued without restarting Stockfish.
      const onOpenLine = selected !== null && ply > 0 && selectedLine?.pv[ply] === uci;
      const firstMove = onOpenLine || (selected !== null && ply > 0) ? -1 : lines.findIndex((line) => line.pv[0] === uci);
      if (onOpenLine || firstMove >= 0) {
        showLine(onOpenLine ? selected : firstMove, onOpenLine ? ply + 1 : 1);
        setHandFen(chess.fen());
        return true;
      }
      // From the starting position, a move outside the variations becomes one more line, computed then explorable.
      if (lines.length > 0 && !candidates.lineFen) {
        candidates.playExtra(uci, chess.fen());
        setHandFen(chess.fen());
        return true;
      }
      // Otherwise we leave the variation and the game continues from the position played.
      exitLine();
      // The moves followed in an open variation stay in the line played: stepping back goes through them.
      setHistory((past) => [...past, ...positionsBeforeLeaving(fen ?? baseFen, candidates.lineFens, ply)]);
      setLastPlayed({ fenBefore: baseFen, fenAfter: chess.fen(), uci });
      setText(chess.fen());
      playBoardSound(soundKindForMove(move.san, Boolean(move.captured)));
      return true;
    } catch {
      return false;
    }
  };
  // Selection, legal moves and promotion: same input as the Review and the exercises.
  const [copyDrag, setCopyDrag] = useState(false);
  const input = useMoveInput({ fen: baseFen, enabled: playing, onMove: playMove });
  const { clearSelection } = input;
  // Right click: square marked, as in the Review; cleared on left click and on change of position.
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  useEffect(() => { clearAnnotations(); }, [shownFen, clearAnnotations]);

  const variantFens = useMemo(() => (candidates.lineFens ? [candidates.fen, ...candidates.lineFens] : []), [candidates.fen, candidates.lineFens]);
  // The verdict Galahad puts on the board (move played, or move of an open variation) stays as the move's badge in the table.
  const judgedFrom = inVariant ? variantFens[candidates.ply - 1] : playedNow?.fenBefore;
  const judgedTo = inVariant ? variantFens[candidates.ply] : playedNow?.fenAfter;
  useEffect(() => {
    const verdict = coachInfo?.verdict;
    if (!verdict || !coachInfo.verdictUci || !judgedFrom || !judgedTo || !playsInto(judgedFrom, coachInfo.verdictUci, judgedTo)) return;
    const key = moveKey(judgedFrom, judgedTo);
    setVerdicts((known) => (known[key] === verdict ? known : { ...known, [key]: verdict }));
  }, [judgedFrom, judgedTo, coachInfo]);
  // The other moves of the table (computer only) are judged while the engine has nothing else to do; in a variation, up to the move reached.
  const walkedLine = useMemo(() => (inVariant ? variantFens.slice(0, candidates.ply + 1) : moveLine), [inVariant, variantFens, candidates.ply, moveLine]);
  useLineVerdicts({
    fens: walkedLine,
    index: inVariant ? candidates.ply : history.length,
    verdicts,
    setVerdicts,
    skip: (inVariant ? candidates.ply === 1 : Boolean(playedNow)) && judgedFrom && judgedTo ? moveKey(judgedFrom, judgedTo) : null,
    depth,
    enabled: !mobile && analysing && !candidates.loading,
  });
  // As in the Review, a move of opening theory is badged as such unless it loses points: on the board and in the table.
  // The table of an open variation starts from the first move played, as the copied PGN does: the moves before the variation, then the variation.
  const fullVariantLine = useMemo(() => [...history, ...variantFens], [history, variantFens]);
  const theoryPlies = useTheoryPlies(inVariant ? fullVariantLine : moveLine);
  const boardPly = history.length + (inVariant ? candidates.ply : 0);
  // Variation open: the opening is read on the variation's line, up to the displayed half-move.
  const gameOpening = usePositionOpening(inVariant ? variantFens : moveLine, inVariant ? candidates.ply : history.length);
  // Phone without Galahad: the opening name takes his place above the board.
  const openingInSlot = mobile && view !== "catalogue" && !coachShown && gameOpening !== null;
  // Read by the held press (lib/press.ts): must reflect the up-to-date history/moveLine, not those of the render where the press began.
  const jumpStepsRef = useRef<JumpSteps>({ prev: () => {}, next: () => {}, keysActive: false, leaveVariant: null });
  jumpStepsRef.current = {
    prev: () => jumpTo(history.length - 1),
    // A held press or key stops at the last known move: only a new one goes on into the engine's line.
    next: (repeat) => { if (redo.length > 0) jumpTo(history.length + 1); else if (!repeat) continueLine(); },
    // Keyboard arrows: only in exploration; an open variation keeps its own (CandidateExplorer).
    keysActive: playing && view !== "catalogue" && candidates.selected === null,
    // Backspace: leaves the open variation (as in the Review).
    leaveVariant: playing && inVariant ? leaveVariant : null,
  };
  const stepBeforeVariant = history.length > 0 ? () => jumpTo(history.length - 1) : undefined;
  // Same for the open variation: the held press on ‹ › also scrolls through it.
  const variantStepRef = useRef<(delta: number) => void>(() => {});
  variantStepRef.current = (delta) => {
    if (candidates.selected === null) { if (delta < 0) jumpStepsRef.current.prev(); return; }
    const ply = candidates.ply + delta;
    if (ply >= 0 && ply <= variantTotal) candidates.showLine(candidates.selected, ply);
    else if (ply < 0) stepBeforeVariant?.();
  };
  /** One half-move back in the open variation; at its start, on into the moves played before it. */
  const variantBack = () => { if (candidates.ply > 0) candidates.showLine(candidates.selected!, candidates.ply - 1); else stepBeforeVariant?.(); };
  const canVariantBack = candidates.ply > 0 || history.length > 0;
  const variantForward = () => { if (candidates.ply < variantTotal) candidates.showLine(candidates.selected!, candidates.ply + 1); else continueLine(); };
  const canVariantForward = candidates.ply < variantTotal || canContinue;
  const lineForward = () => jumpStepsRef.current.next();
  const canLineForward = redo.length > 0 || canContinue;
  usePositionKeys({ pointer, pressed, jumpStepsRef, isPlaying: () => session.playing, setRing, clearSelection });

  /** Switches to exploration (from editing or the catalogue): the move history starts again from zero. */
  const startExploring = () => { setView("editor"); setPlaying(true); setHistory([]); setRing(null); };
  /** Switches to editing on the displayed position. The open variation is closed, even at its first position: left open, it locks the board. */
  const startEditing = () => { if (candidates.lineFen) setText(candidates.lineFen); candidates.exitLine(); setView("editor"); setPlaying(false); };

  // Eraser active: no piece dragging (a touch on a piece would start a drag and cancel the click); pressing and sliding over the board erases piece after piece instead.
  const erasing = editable && !playing && view !== "catalogue" && tool === ERASE_TOOL;
  const erasePointer = useRef(false);
  const eraseBase = useRef<FenParts | null>(null);
  const eraseAt = (event: ReactPointerEvent<HTMLElement>) => {
    const square = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-square]")?.getAttribute("data-square");
    if (!square) return;
    const next = setPiece(eraseBase.current ?? current, square, null);
    eraseBase.current = next;
    update(next);
  };
  const eraseGesture = useRef(false);
  const eraseEnd = () => { erasePointer.current = false; eraseBase.current = null; eraseGesture.current = false; };
  const eraseHandlers = erasing ? {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !(event.target as Element).closest("[data-square]")) return;
      erasePointer.current = true; eraseBase.current = current; eraseAt(event);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => { if (erasePointer.current) eraseAt(event); },
    onPointerUp: eraseEnd,
    onPointerCancel: eraseEnd,
  } : {};

  const boardOptions: ChessboardOptions = {
    arrowOptions: HIDDEN_LIBRARY_ARROWS,
    ...BASE_BOARD_OPTIONS, id: "position",
    // Alt+drag copies: the original stays visible on its square.
    ...(copyDrag ? { draggingPieceGhostStyle: COPY_DRAG_GHOST } : {}),
    pieces,
    position: shownFen,
    boardOrientation: orientation,
    allowDragging: (editable || playing) && !erasing,
    allowDragOffBoard: !playing,
    showAnimations: (!editable || playing) && boardIsMeasurable("position"),
    squareStyles: mergeSquareStyles(mergeSquareStyles(checkSquareStyles(shownFen), threatSquareStyles(coachInfo?.marks ?? [])), interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets)),
    // Play: grabbing a piece of the side to move shows its legal moves, like a click.
    onPieceDrag: ({ isSparePiece, square }) => { clearAnnotations(); setCopyDrag(editable && pressed.current.alt); if (!isSparePiece && square) input.showLegalMoves(square); },
    onPieceDragCancel: clearSelection,
    // Dragging a piece of the board moves it wherever you want (occupied square overwritten); dropping it outside the board removes it. With Alt, it is a copy: the original stays.
    onPieceDrop: withPieceReturn(({ piece: dragged, sourceSquare, targetSquare }) => {
      if (!editable && !playing) return false;
      if (playing) return !dragged.isSparePiece && targetSquare !== null && input.handleDrop(sourceSquare, targetSquare);
      // Palette piece (SparePiece): placed on the targeted square, no effect outside the board.
      if (dragged.isSparePiece) {
        const letter = PALETTE.find((item) => item.key === dragged.pieceType)?.letter;
        if (!targetSquare || !letter) return false;
        // Piece released on its own place in the ring: cancellation, nothing is placed.
        if (ring) {
          const layout = ringLayout(ring, squareSize || 56);
          const slot = ringOffset(dragged.pieceType, layout.radius);
          if (Math.hypot(pointer.current.x - (layout.x + slot.left), pointer.current.y - (layout.y + slot.top)) < layout.piece * 0.6) return false;
        }
        place(targetSquare, letter);
        return true;
      }
      const piece = current.board[8 - Number(sourceSquare[1])][sourceSquare.charCodeAt(0) - 97];
      if (targetSquare === sourceSquare) return true;
      const copying = pressed.current.alt;
      if (!targetSquare) { if (!copying) update(setPiece(current, sourceSquare, null)); }
      else if (piece) place(targetSquare, piece, copying ? current : setPiece(current, sourceSquare, null));
      return true;
    }),
    // Click: places the piece chosen in the palette; Ctrl+click: places the last piece again; right click: marks the square (in Edit: removes the piece).
    onSquareClick: ({ square }) => {
      clearAnnotations();
      // Variation displayed outside a game: the board is read-only (navigation by arrows / buttons).
      if (!editable && !playing) return;
      if (playing) return input.handleSquareClick(square);
      const { ctrl } = pressed.current;
      if (tool === ERASE_TOOL) { update(setPiece(current, square, null)); return; }
      const letter = toolLetter ?? (ctrl ? lastPiece : null);
      if (letter) place(square, letter);
      if (!ctrl && toolFromRing.current) setTool(null);
    },
    onSquareRightClick: ({ square }) => {
      // Edit: right click removes the piece from the square (no mark).
      if (!playing && editable) { update(setPiece(current, square, null)); return; }
      if (playing) clearSelection();
      toggleSquareAnnotation(square);
    },
  };

  // “Copy the line / the FEN” of the menu: what is on the board goes to the clipboard, the row says “Copied” for a moment.
  const [copied, setCopied] = useState<"pgn" | "fen" | null>(null);
  const copyToClipboard = (kind: "pgn" | "fen", closeMenu: () => void) => {
    // In an open variation the line is the one played so far followed by the variation up to the displayed half-move.
    const line = inVariant ? [...history, ...variantFens.slice(0, candidates.ply + 1)] : moveLine;
    const value = kind === "pgn" ? linePgn(line) : baseFen ?? shownFen;
    if (!value || !navigator.clipboard) return;
    void navigator.clipboard.writeText(value).then(() => { setCopied(kind); window.setTimeout(() => { setCopied(null); closeMenu(); }, 900); }, () => undefined);
  };

  // “Paste a line”: the moves of a pasted PGN become the line played, the exploration goes on from its last position.
  const [pasting, setPasting] = useState<string | null>(null);
  const pasted = pasting === null ? null : parsePastedLine(pasting);
  const loadPasted = () => {
    if (pasted?.kind !== "line") return;
    candidates.exitLine();
    setHistory(pasted.fens.slice(0, -1));
    setRedo({ at: "", fens: [] });
    setLoadedId(null);
    setText(pasted.fens[pasted.fens.length - 1]);
    setPasting(null);
  };

  // Where “Restart” goes: the open catalogue position, the one opened from another screen (the moves that led to it stay), otherwise the first of the line played.
  const opened = session.lead;
  const fromOpened = !loaded && opened.length > 0 && opened.every((past, index) => moveLine[index] && fenPositionKey(moveLine[index]) === fenPositionKey(past));
  const restartFen = fromOpened ? opened[opened.length - 1] : loaded?.fen ?? moveLine[0];
  const restartHistory = fromOpened ? opened.slice(0, -1) : [];
  const canRestart = inVariant || redo.length > 0 || history.length !== restartHistory.length || Boolean(restartFen && fen && fenPositionKey(restartFen) !== fenPositionKey(fen));
  const restart = () => {
    candidates.exitLine();
    if (restartFen) setText(restartFen);
    setHistory(restartHistory);
    setRedo({ at: "", fens: [] });
  };
  /** “Starting position” in exploration: a fresh line on the initial position, whatever was open. */
  const startOver = () => {
    candidates.exitLine();
    Object.assign(session, { lead: [] });
    setLoadedId(null);
    setHistory([]);
    setRedo({ at: "", fens: [] });
    setText(START_FEN);
  };

  /** Menu of the play bar (analysis, Galahad, Restart, Starting position, Flip), the same under “Previous / Next” and under the variation navigation. */
  const menu = <PopupMenu className="position-menu" triggerClassName="position-icon-button menu-more" icon={<MoreHorizontal size={18} aria-hidden="true" />} label="Menu" title={t("position.menuTitle")}>{(closeMenu) => <>
    <label className="popup-menu-item">
      <input type="checkbox" className="switch" checked={analysisOn} onChange={(event) => setAnalysing(event.target.checked)} />
      {t("position.analysis")}
    </label>
    <label className="popup-menu-item">
      <input type="checkbox" className="switch" checked={galahad && analysisOn} onChange={(event) => setGalahad(event.target.checked)} />
      {t("position.galahad")}
    </label>
    {/* Back to where the line began (see `restartFen`), undone moves erased: greyed when already there. */}
    <button type="button" className="popup-menu-item" disabled={!canRestart} onClick={() => { restart(); closeMenu(); }}><RotateCcw size={16} aria-hidden="true" />{t("position.restart")}</button>
    <button type="button" className="popup-menu-item" onClick={() => { startOver(); closeMenu(); }}><Crown size={16} aria-hidden="true" />{t("position.startPosition")}</button>
    <button type="button" className="popup-menu-item" onClick={() => { setFlipped((value) => !value); closeMenu(); }}><FlipHorizontal2 size={16} aria-hidden="true" />{t("position.flip")}</button>
    <button type="button" className="popup-menu-item" onClick={() => copyToClipboard("pgn", closeMenu)}>{copied === "pgn" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied === "pgn" ? t("position.copied") : t("position.copyLine")}</button>
    <button type="button" className="popup-menu-item" onClick={() => { setPasting(""); closeMenu(); }}><ClipboardPaste size={16} aria-hidden="true" />{t("position.pasteLine")}</button>
    <button type="button" className="popup-menu-item" onClick={() => copyToClipboard("fen", closeMenu)}>{copied === "fen" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied === "fen" ? t("position.copied") : t("position.copyFen")}</button>
  </>}</PopupMenu>;

  /* Edit: the pieces are placed around the board, like chess.com / lichess: Black's row above the black side, White's below the white side (they swap when the board is flipped). Touching the chosen piece again goes back to moving. */
  const editing = !playing && view !== "catalogue";
  /* Undo in Edit: the previous texts of the position (a press-and-slide erasure counts as one step). Leaving Edit forgets them. */
  const undoStack = useRef<string[]>([]);
  const [undoDepth, setUndoDepth] = useState(0);
  const previousText = useRef(text);
  const undoing = useRef(false);
  useEffect(() => {
    const before = previousText.current;
    previousText.current = text;
    if (before === text) return;
    if (undoing.current) { undoing.current = false; return; }
    if (!editing) { undoStack.current = []; setUndoDepth(0); return; }
    if (eraseBase.current) { if (eraseGesture.current) return; eraseGesture.current = true; }
    undoStack.current = [...undoStack.current.slice(-49), before];
    setUndoDepth(undoStack.current.length);
  }, [text, editing]);
  const undo = () => {
    const previous = undoStack.current[undoStack.current.length - 1];
    if (previous === undefined) return;
    undoStack.current = undoStack.current.slice(0, -1);
    if (previous !== text) undoing.current = true;
    setText(previous);
    setUndoDepth(undoStack.current.length);
  };
  const paletteRow = (color: "w" | "b") => (
    <div className="position-palette" role="group" aria-label={`${t("position.palette")} · ${color === "w" ? t("position.sideWhite") : t("position.sideBlack")}`}>
      {PALETTE.filter((item) => item.key[0] === color).map((item) => (
        <button key={item.key} type="button" className="position-tool" aria-pressed={tool === item.key} aria-label={item.label} title={item.label} onClick={() => chooseTool(item.key)}
          onTouchStart={(event) => { const { clientX: x, clientY: y } = event.touches[0]; paletteTouch.current = { x, y }; }}
          onTouchEnd={(event) => {
            const { clientX, clientY } = event.changedTouches[0];
            // Beyond the library's drag distance, the piece was dragged to the board.
            if (Math.hypot(clientX - paletteTouch.current.x, clientY - paletteTouch.current.y) >= 8) return;
            event.preventDefault();
            chooseTool(item.key);
          }}>
          {/* Same drag-and-drop identifier as the ring: the palette can be dragged only when the ring is closed. */}
          {ring ? pieces[item.key]?.() : <SparePiece pieceType={item.key} />}
        </button>
      ))}
    </div>
  );
  /* Eraser and menu (side to move, actions, castling, FEN): in the panel on computer, in the bottom bar on phone — where Exploration has its arrows and its menu. */
  const eraserButton = (
    <button type="button" className="position-icon-button position-eraser" aria-pressed={tool === ERASE_TOOL} aria-label={t("position.eraser")} title={t("position.eraser")} onClick={() => { toolFromRing.current = false; setTool(tool === ERASE_TOOL ? null : ERASE_TOOL); }}>
      <Eraser size={18} aria-hidden="true" />
    </button>
  );
  const undoButton = (
    <button type="button" className="position-icon-button position-undo" disabled={undoDepth === 0} aria-label={t("position.undo")} title={t("position.undo")} onClick={undo}>
      <Undo2 size={18} aria-hidden="true" />
    </button>
  );
  const editMenu = (
    <PopupMenu className="position-menu" triggerClassName="position-icon-button menu-more" icon={<MoreHorizontal size={18} aria-hidden="true" />} label="Menu" title={t("position.actionsTitle")}>{(closeMenu) => <>
      <label className="popup-menu-item">
        <input type="checkbox" className="switch" checked={current.turn === "b"} onChange={(event) => update({ ...current, turn: event.target.checked ? "b" : "w" })} />
        {t("position.blackToMove")}
      </label>
      <button type="button" className="popup-menu-item" onClick={() => { setText(START_FEN); closeMenu(); }}><Crown size={16} aria-hidden="true" />{t("position.startPosition")}</button>
      <button type="button" className="popup-menu-item" onClick={() => { update(clearBoard(current)); closeMenu(); }}><Trash2 size={16} aria-hidden="true" />{t("position.clearBoard")}</button>
      <button type="button" className="popup-menu-item" onClick={() => { setFlipped((value) => !value); closeMenu(); }}><FlipHorizontal2 size={16} aria-hidden="true" />{t("position.flip")}</button>
      <button type="button" className="popup-menu-item" disabled={!fen} onClick={() => { setView("catalogue"); closeMenu(); }}><Save size={16} aria-hidden="true" />{t("position.saveToCatalogue")}</button>
      <div className="position-castling" role="group" aria-label={t("position.castlingLabel")}>
        {CASTLING_RIGHTS.map(({ right }) => (
          <label key={right}>
            <input
              type="checkbox"
              className="switch"
              checked={current.castling.includes(right) && possibleCastling.includes(right)}
              disabled={!possibleCastling.includes(right)}
              onChange={(event) => update({ ...current, castling: event.target.checked ? current.castling + right : current.castling.replace(right, "") })}
            />
            {t(`position.castle.${right}`)}
          </label>
        ))}
      </div>
      <textarea className="pgn-textarea position-fen" rows={2} value={text} spellCheck={false} aria-label={t("position.fenLabel")} onChange={(event) => setText(event.target.value)} />
    </>}</PopupMenu>
  );

  return (
    <section ref={layoutRef} {...eraseHandlers} className={`review-layout position-layout highlights-mode${view === "catalogue" ? " catalogue-open" : ""}${editing && tool === ERASE_TOOL ? " position-erasing" : ""}${playing && view !== "catalogue" ? " game-review-layout" : ""}`} style={(squareSize > 0 ? { "--position-square": `${squareSize}px` } : undefined) as CSSProperties | undefined}>
      <section className="game-review-highlights" aria-label={t("position.sectionLabel")}>
        <ChessboardProvider options={boardOptions}>
        {ring && <PieceRing center={ring} size={squareSize || 56} tool={tool} onPick={(key) => { toolFromRing.current = true; setTool(tool === key ? null : key); }} />}
        <BoardWorkspace
          orientation={orientation}
          evaluation={whiteEvaluation}
          masked={!analysing}
          maskedLabel={t("position.evalOff")}
          computing={candidates.computing}
          panelLabel={t("position.boardPanel")}
          top={editing ? paletteRow(topColor) : <ReviewPlayerProfile name={topColor === "w" ? t("position.sideWhite") : t("position.sideBlack")} color={topColor} captured={shownCaptured} />}
          bottom={editing ? paletteRow(topColor === "w" ? "b" : "w") : <ReviewPlayerProfile name={topColor === "w" ? t("position.sideBlack") : t("position.sideWhite")} color={topColor === "w" ? "b" : "w"} captured={shownCaptured} />}
          board={
            <>
              <Chessboard />
              <DrawnArrows fen={boardOptions.position} canReplay={!editing} />
              <SquareKeys options={boardOptions} />
              {listedArrows.length > 0 && <BestMovesArrows orientation={orientation} highlightedRank={candidates.hovered} color={ARROW_COLORS[rootSide]} arrows={listedArrows} />}
              {hoverArrow && <BestMovesArrows orientation={orientation} highlightedRank={hoverArrow.rank} color={ARROW_COLORS[rootSide]} arrows={[hoverArrow]} />}
              {showArrows && lineArrow && <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[lineArrow.side]} arrows={[{ uci: lineArrow.uci, rank: 0 }]} />}
              {showArrows && lineEndMoves.length > 0 && <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[lineEndSide]} arrows={lineEndMoves.map((uci, rank) => ({ uci, rank }))} />}
              {showArrows && coachInfo?.moveUci && rootArrows.length === 0 && !inVariant && <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[rootSide]} arrows={[{ uci: coachInfo.moveUci, rank: 0 }]} />}
              {!matedKing && coachInfo?.verdict && coachInfo.verdictUci && <VerdictBadge square={coachInfo.verdictUci.slice(2, 4)} orientation={orientation} classification={displayClassification({ classification: coachInfo.verdict }, boardPly <= theoryPlies)} />}
              {matedKing && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
              {input.pendingPromotion && (
                <PromotionPicker square={input.pendingPromotion.to} color={input.pendingPromotion.color} orientation={orientation} pieces={pieces} onSelect={input.choosePromotion} onCancel={input.cancelPromotion} />
              )}
            </>
          }
          inspector={
            <aside className="review-live-inspector">
              <InspectorTabs
                label={t("position.tabsLabel")}
                value={view === "catalogue" ? "catalogue" : playing ? "explore" : "edit"}
                onChange={(tab) => {
                  if (tab === "explore") startExploring();
                  else if (tab === "catalogue") setView("catalogue");
                  else startEditing();
                }}
                tabs={[
                  { id: "explore", label: t("position.tabExplore"), disabled: !fen, title: fen ? undefined : t("position.invalidTab") },
                  { id: "edit", label: t("position.tabEdit") },
                  { id: "catalogue", label: t("position.tabCatalogue") },
                ]}
              />
              <div className={`inspector-tab-content position-editor${playing && view !== "catalogue" ? ` inspector-coach-tab${analysing ? "" : " analysis-off"}${galahad ? "" : " coach-hidden"}` : ""}`}>
                {view === "catalogue" ? (
                  <PositionCatalog
                    key={loaded?.id ?? "nouvelle"}
                    positions={positions}
                    currentFen={fen}
                    pieces={pieces}
                    activeId={loaded?.id ?? null}
                    onSave={(title, subtitle, tag) => { if (!fen) return; const next = addPosition(fen, title, subtitle, tag); setPositions(next); setLoadedId(next[0].id); }}
                    onUpdate={(id, title, subtitle, tag) => { if (fen) setPositions(updatePosition(id, fen, title, subtitle, tag)); }}
                    onLoad={(saved) => { setText(saved.fen); setLoadedId(saved.id); startExploring(); }}
                    onDelete={(id) => {
                      const index = positions.findIndex((item) => item.id === id);
                      if (index < 0) return;
                      setUndoPosition({ item: positions[index], index });
                      setPositions(removePosition(id));
                    }}
                  />
                ) : (
                <>
                {loaded && (
                  <p className="position-loaded">
                    <strong>{loaded.title || t("position.untitled")}</strong>
                    <small>{loaded.subtitle}{loaded.tag && ` · ${loaded.tag}`}{playing ? ` · ${t("position.inPlay")}` : loaded.fen !== fen && ` · ${t("position.modified")}`}</small>
                    <button type="button" className="position-loaded-close" title={t("position.leaveTitle")} aria-label={t("position.leave")} onClick={() => { setLoadedId(null); startEditing(); setHistory([]); }}><X size={16} aria-hidden="true" /></button>
                  </p>
                )}
                {playing ? (
                  <>
                    {/* Variation open (clicked line or Galahad): the strip shows its moves (as in the Review), not those of the game. */}
                    {inVariant && candidates.lineFens
                      ? <PositionMoveStrip
                          fens={fullVariantLine}
                          verdicts={verdicts}
                          theoryPlies={theoryPlies}
                          index={history.length + candidates.ply}
                          onJump={(at) => (at <= history.length ? jumpTo(at) : candidates.showLine(candidates.selected!, at - history.length))}
                          hideOpening={mobile}
                          onLeave={leaveVariant}
                          bar={mobile ? {
                            leading: menu,
                            previous: { disabled: !canVariantBack, onStep: variantBack, repeat: () => variantStepRef.current(-1) },
                            next: { disabled: !canVariantForward, onStep: variantForward, repeat: () => variantStepRef.current(1) },
                                          } : undefined}
                        />
                      : <PositionMoveStrip verdicts={verdicts} theoryPlies={theoryPlies} fens={moveLine} index={history.length} onJump={jumpTo} hideOpening={mobile && !inVariant} bar={mobile ? { previous: { disabled: history.length === 0, onStep: () => jumpTo(history.length - 1), repeat: () => jumpStepsRef.current.prev() }, next: { disabled: !canLineForward, onStep: lineForward, repeat: () => jumpStepsRef.current.next(true) }, leading: menu } : undefined} />}
                    {/* Previous / next arrows without a label, as in the rest of the app; the menu groups the analysis, Galahad, Restart and Flip. */}
                    {inVariant ? (mobile ? null : (
                      /* Variation open: the same bar as the Review and Training (variation number and current half-move), then the menu. */
                      <LineNavBar
                        onPrevious={variantBack}
                        onNext={variantForward}
                        repeatPrevious={() => variantStepRef.current(-1)}
                        repeatNext={() => variantStepRef.current(1)}
                        canPrevious={canVariantBack}
                        canNext={canVariantForward}
                        counter={t("position.variantCounter", { n: candidates.selected! + 1, ply: candidates.ply, total: variantTotal })}
                      >{menu}</LineNavBar>
                    )) : mobile ? null : (
                    /* Same arrow bar as in a variation, the Review and Training (without a “back” button). */
                    <LineNavBar
                      onPrevious={() => jumpTo(history.length - 1)}
                      onNext={lineForward}
                      repeatPrevious={() => jumpStepsRef.current.prev()}
                      repeatNext={() => jumpStepsRef.current.next(true)}
                      canPrevious={history.length > 0}
                      canNext={canLineForward}
                      previousLabel={t("position.prevMove")}
                      nextLabel={t("position.nextMove")}
                    >{menu}</LineNavBar>
                    )}
                  </>
                ) : (
                  <>
                {mobile ? (
                  <div className="position-moves position-edit-moves"><MoveStripBar label={t("position.tabEdit")} items={[]} leading={editMenu} trailing={<>{undoButton}{eraserButton}</>} /></div>
                ) : (
                  <div className="position-edit-bar"><div className="position-edit-tools">{undoButton}{eraserButton}</div>{editMenu}</div>
                )}
                <p className="inspector-muted position-tool-hint">
                  {tool === ERASE_TOOL ? t("position.hintErase") : toolLetter ? t("position.hintPlace") : t("position.hintChoose")}
                </p>
                {"error" in parsed && <p className="import-feedback is-error" role="alert">{parsed.error}</p>}
                <p className="key-hint" role="note" aria-label={t("position.tipRingLabel")}><KeyCap>P</KeyCap>{t("position.tipRing")}</p>
                <p className="key-hint" role="note"><KeyCap>{ALT_KEY}</KeyCap>{t("position.tipCopy")}</p>
                <p className="key-hint" role="note"><KeyCap>{CTRL_KEY}</KeyCap>{t("position.tipRepose")}</p>
                  </>
                )}
                {playing && (
                  <>
                {analysing && <CandidateExplorer fen={fen ?? START_FEN} candidates={candidates} onBeforeStart={stepBeforeVariant} onAfterEnd={continueLine} />}
                {/* Without Galahad: the opening name is written in his place (above the board). */}
                {openingInSlot && <p className="position-opening position-opening-slot">{gameOpening}</p>}
                {coachShown && <LifeReactionContext.Provider value={mateReaction}><PositionCoach info={coachInfo} thinking={candidates.loading} idle white={playerColor === "w"} silent={!commentsOpponent && (playedNow !== null || (handFen !== null && handFen === candidates.lineFen))} opening={openingByCoach ? gameOpening : null} tablebase={playedNow ? { fen: playedNow.fenBefore, playedUci: playedNow.uci } : { fen: fen ?? START_FEN }} /></LifeReactionContext.Provider>}
                  </>
                )}
                </>
                )}
              </div>
            </aside>
          }
        />
        </ChessboardProvider>
      </section>
      {pasting !== null && (
        <ConfirmDialog title={t("position.pasteTitle")} confirmLabel={t("position.pasteLoad")} confirmClassName="primary-button" confirmDisabled={pasted?.kind !== "line"} onConfirm={loadPasted} onCancel={() => setPasting(null)}>
          <textarea className="pgn-textarea position-fen" rows={5} value={pasting} spellCheck={false} autoFocus placeholder={t("position.pasteHint")} aria-label={t("position.pasteTitle")} onChange={(event) => setPasting(event.target.value)} />
          {pasted?.kind === "fen" && <p className="import-feedback is-error" role="alert">{t("position.pasteIsFen")}</p>}
          {pasted?.kind === "invalid" && pasting.trim() !== "" && <p className="import-feedback is-error" role="alert">{t("position.pasteInvalid")}</p>}
        </ConfirmDialog>
      )}
      {undoPosition && (
        <UndoToast
          key={undoPosition.item.id}
          message={t("position.deleted", { title: undoPosition.item.title || t("position.untitled") })}
          onUndo={() => { setPositions(restorePosition(undoPosition.item, undoPosition.index)); setUndoPosition(null); }}
          onDismiss={dismissUndoPosition}
        />
      )}
    </section>
  );
}
