import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import WorkshopHeading from "./WorkshopHeading";
import MasteryHeading from "./MasteryHeading";
import { DrillStage } from "./DrillStage";
import { Chess } from "chess.js";
import { ChevronDown, ChevronRight, FastForward, Flag, Play, RotateCcw } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import { CentrePicture } from "./TrainingCards";
import AccessibleChessboard from "../board/AccessibleChessboard";
import { GameThumb, GameThumbSprite } from "../board/GameThumb";
import { MoveStripBar, lineStripItems } from "../MoveStrip";
import CoachSays from "./CoachSays";
import { isTypingTarget } from "../../lib/keyboard";
import { useSettings } from "../../hooks/useSettings";
import { useSessionState } from "../../hooks/useSessionState";
import { useSettledFavorites } from "../../hooks/useSettledFavorites";
import { useBoardSound } from "../../hooks/useBoardSound";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, canDragSideToMove } from "../../lib/boardTheme";
import { soundKindForMove } from "../../lib/boardSound";
import { useMateReaction } from "../../hooks/useMateReaction";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { VerdictBadge } from "../review/BoardOverlays";
import { useReferenceEval } from "../PositionCoach";
import { whitePovScore } from "../../lib/reviewFormat";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles, moveHintSquareStyles } from "../../lib/lastMove";
import { acquireEngine, type EngineLease } from "../../lib/enginePool";
import { cacheEvaluation, getCachedEvaluation } from "../../lib/evaluationCache";
import { formatNumber, tr } from "../../i18n";
import { L } from "../../lib/hints/core";
import { givenMove, opponentThreat } from "../../lib/hints/moveIdea";
import { sideToMoveLine } from "./exerciseConstants";
import { englishFamilyName, openingName, variationName } from "../../lib/openings";
import { FEATURED_FAMILIES, openingIdea, positionVerdict } from "../../lib/openingIdeas";
import {
  buildFamilies, dueStudies, learnedOpenings, openingLearned, familiesInGroup, type OpeningGroup, familyOf, familySide, findFamily, loadOpeningLines, loadOpeningStudy, mainMove, nameAt, namingMoves, nodeAt, loadOpeningVary, pickReply, recordOpeningStudy, saveOpeningVary, VARY_CHANCE, studyId, studyStatus, treeFor, variedTree, withCollections,
  type BookFamily, type BookLine, type BookNode,
} from "../../lib/openingBook";
import type { EngineEval } from "../../lib/types";
import { withPieceReturn } from "../../lib/pieceReturn";
import HintButton from "./HintButton";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import SearchField from "../SearchField";
import SelectField from "../SelectField";
import SideSelector from "./SideSelector";
import FavoriteButton from "./FavoriteButton";
import LinkedTraps from "./LinkedTraps";
import { DRILL_ROUNDS, favoriteLines, openingToReview, reachableTraps } from "../../lib/drill";
import OpponentVary from "./OpponentVary";
import MyTraining, { FavoritesNote, OPENING_GROUPS, type AutoStart, type Scope } from "./MyTraining";
import { favoriteId, loadFavorites, setTrapFavorites, toggleOpeningFavorite, toggleTrapFavorite, type OpeningFavorite } from "../../lib/favorites";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";
import { recordPractice } from "./trainingSessions";

type Color = "w" | "b";
type Row = { family: BookFamily; favorite: OpeningFavorite | null };
/** `sans`: the moves played since the start; `bookEnd`: number of half-moves at the end of theory (null while still in the book). */
type Session = {
  family: BookFamily; variation: string | null; color: Color; sans: string[];
  bookEnd: number | null; errors: number; hint: 0 | 1 | 2; reveal: string | null; message: { text: string; tone: "warning" | "neutral" } | null;
  extra: number; ended: boolean; recorded: boolean;
  /** The opponent varies his play this round: the tree of another opening (another defence, another first move) instead of the one chosen. */
  altTree: BookNode | null;
  /** Free play only: number of moves on the board after stepping back; null = the latest position. */
  view: number | null;
};

/** Half-moves played freely against Stockfish after the theory, before Galahad's conclusion (“Continuer” adds as many). */
const FREE_PLIES = 6;
/** Delay before theory's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
const REPLY_DEPTH = 10;
const EVAL_DEPTH = 12;
/** Families listed without a search: those whose idea Galahad knows. */
const FEATURED = new Set(FEATURED_FAMILIES);

const camp = (side: Color) => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const variationLabel = (id: string | null) => (id === null ? L("Toutes les variantes", "All variations") : id === "" ? L("Ligne de base", "Base line") : variationName(id));

/** Stockfish evaluation of a position, via the cache shared with the Review. */
async function evaluateFen(fen: string, depth: number, lease: { current: EngineLease | null }): Promise<EngineEval> {
  const cached = getCachedEvaluation(fen, depth);
  if (cached) return cached;
  lease.current ??= acquireEngine();
  const evaluation = await lease.current.evaluate(fen, depth, 8000, true);
  cacheEvaluation(fen, depth, evaluation);
  return evaluation;
}

type Replay = { fens: string[]; steps: { san: string; from: string; to: string; uci: string }[] };
function replay(sans: readonly string[]): Replay {
  const chess = new Chess();
  const fens = [chess.fen()];
  const steps: Replay["steps"] = [];
  for (const san of sans) {
    const move = chess.move(san);
    steps.push({ san: move.san, from: move.from, to: move.to, uci: move.from + move.to });
    fens.push(chess.fen());
  }
  return { fens, steps };
}

/**
 * Learning an opening: you choose a family (among all those of the Lichess base), a side and a variation; the theory is played
 * on both sides (the opponent varies), then Stockfish takes over for a few moves and Galahad concludes on the evaluation.
 * `focus`: opening coming from the Diagnosis (French or English name of the family), which preselects family and side.
 */
export default function OpeningLearner({ stage = null, busy = false, focus = null, autoStart = null, onStarted, onBack, onRunChange, actions }: {
  stage?: HTMLElement | null; busy?: boolean; focus?: { opening: string; color: Color; at: number } | null;
  /** Launch buttons of the workshop, on a phone only. */
  actions?: ReactNode;
  /** A launch button asks for a series, or for the opening of the day, to start straight away; `onStarted` says the request was taken. */
  autoStart?: AutoStart | null; onStarted?: () => void;
  onBack?: (back: { label: string; go: () => void } | null) => void;
  onRunChange?: (running: boolean) => void;
}) {
  const settings = useSettings();
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const [families, setFamilies] = useState<BookFamily[] | null>(null);
  const [study, setStudy] = useState(loadOpeningStudy);
  const [favorites, setFavorites] = useState(loadFavorites);
  const [listColor, setListColor] = useState<Color>("w");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ family: BookFamily; variation: string | null } | null>(null);
  // “Opponent varies his play”: off by default, so the training stays on the chosen opening.
  const [vary, setVary] = useState(loadOpeningVary);
  const chooseVary = (next: boolean) => { setVary(next); saveOpeningVary(next); };
  const [session, setSession] = useState<Session | null>(null);
  const [drilling, setDrilling] = useState<false | Scope>(false);
  // The list keeps its order while stars are given or removed (see useSettledFavorites).
  const listed = useSettledFavorites(favorites, `${search}|${selected?.family.id ?? ""}|${drilling ? 1 : 0}|${session ? 1 : 0}`);
  const [openGroups, setOpenGroups] = useSessionState<Set<OpeningGroup>>("opening-groups-open", new Set());
  const toggleGroup = (id: OpeningGroup) => setOpenGroups((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const groupIds = useMemo(() => OPENING_GROUPS.map((group) => ({ ...group, families: new Set(familiesInGroup(families ?? [], group.id).map(({ id }) => id)) })), [families]);
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  const { playBoardSound } = useBoardSound(true, 1.0);
  const lease = useRef<EngineLease | null>(null);
  // The defence drawn last time in a collection (“Replies to 1.e4”, “Replies to 1.d4”): not drawn twice in a row.
  const lastDefense = useRef<string | null>(null);
  const judging = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void loadOpeningLines().then((lines) => { if (!cancelled) setFamilies(withCollections(buildFamilies(lines))); }).catch(() => { if (!cancelled) setFamilies([]); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => () => { lease.current?.release(); lease.current = null; }, []);

  useEffect(() => {
    if (!autoStart || (typeof autoStart !== "string" && !families)) return;
    onStarted?.();
    const family = typeof autoStart === "string" ? undefined : families?.find(({ id }) => id === autoStart.id);
    setSelected(null);
    setDrilling(typeof autoStart === "string" ? autoStart : false);
    // The opening of the day is played as such: the opponent does not turn to another one.
    if (family) begin(family, null, familySide(family), false); else setSession(null);
  }, [autoStart, onStarted, families]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrival from the Diagnosis: the family and the side are preselected, it only remains to start.
  const handledFocus = useRef(0);
  useEffect(() => {
    if (!focus || !families || handledFocus.current === focus.at) return;
    handledFocus.current = focus.at;
    const family = findFamily(families, englishFamilyName(focus.opening));
    setSession(null);
    setDrilling(false);
    setListColor(focus.color);
    if (family) setSelected({ family, variation: null });
  }, [focus, families]);

  const tree = useMemo(() => {
    if (!session) return null;
    if (session.altTree) return session.altTree;
    const lines = session.variation === null ? session.family.lines : session.family.variations.find((variation) => variation.id === session.variation)?.lines ?? session.family.lines;
    return treeFor(session.family, lines);
  }, [session?.family, session?.variation, session?.altTree]); // eslint-disable-line react-hooks/exhaustive-deps

  const sans = session?.sans;
  const { fens, steps } = useMemo(() => replay(sans ?? []), [sans]);
  const fen = fens[fens.length - 1];
  const chessNow = useMemo(() => new Chess(fen), [fen]);
  const turn = chessNow.turn();
  const over = chessNow.isGameOver();
  const color = session?.color ?? (selected ? listColor : "w");
  const userToMove = turn === color;
  const node: BookNode | null = session && tree && session.bookEnd === null ? nodeAt(tree, session.sans) : null;
  const freePlayed = session && session.bookEnd !== null ? session.sans.length - session.bookEnd : 0;
  const finished = Boolean(session && (session.ended || over || (session.bookEnd !== null && userToMove && freePlayed >= FREE_PLIES + session.extra)));
  // Stepped back in free play: the board shows an earlier position, from which another move can be tried (never back inside the theory).
  const view = session?.view ?? steps.length;
  const atEnd = view === steps.length;
  const shownFen = fens[view];
  const shownTurn = shownFen.split(" ")[1];
  const userTurn = Boolean(session && (atEnd ? !finished && userToMove : session.bookEnd !== null && view >= session.bookEnd && shownTurn === color));
  const inSession = Boolean(session);
  // Session or selection card: the “‹ Ouvertures” bar leaves it.
  const inSubScreen = inSession || Boolean(selected);

  const running = Boolean(session) || Boolean(drilling);
  useEffect(() => { onRunChange?.(running); return () => onRunChange?.(false); }, [running, onRunChange]);
  useEffect(() => { clearAnnotations(); }, [shownFen, clearAnnotations]);

  // One step along the game; reread at every render, so up to date when a held press repeats it.
  const stepRef = useRef<(delta: number) => void>(() => {});
  stepRef.current = (delta) => {
    const next = Math.min(steps.length, Math.max(0, view + delta));
    if (next === view) return;
    playBoardSound(delta > 0 ? soundKindForMove(steps[view].san) : "move");
    setSession((state) => {
      if (!state) return state;
      const target = Math.min(state.sans.length, Math.max(0, (state.view ?? state.sans.length) + delta));
      return { ...state, view: target === state.sans.length ? null : target };
    });
  };

  // Free play: ← / → browse the moves like the “‹ ›” buttons.
  const browsable = Boolean(session && session.bookEnd !== null);
  useEffect(() => {
    if (!browsable) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      stepRef.current(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [browsable]);

  const leaveRef = useRef(() => {});
  const actionsRef = useRef<HTMLDivElement>(null);
  useActionShortcuts(actionsRef);
  leaveRef.current = () => { if (session) { setSession(null); setStudy(loadOpeningStudy()); } else setSelected(null); };
  useEffect(() => {
    onBack?.(inSubScreen ? { label: L("Ouvertures", "Openings"), go: () => leaveRef.current() } : null);
    return () => onBack?.(null);
  }, [inSession, inSubScreen, onBack]);

  // End of theory: no known move left in the book. The session counts once, based on the theory's mistakes.
  useEffect(() => {
    if (!session || !tree || session.bookEnd !== null) return;
    const current = nodeAt(tree, session.sans);
    if (!current || current.children.length) return;
    const outcome = { ok: session.errors === 0, hints: session.hint, solutionShown: session.hint >= 2, seconds: null };
    // A round against another opening does not count for the one being trained.
    if (!session.altTree) setStudy(recordOpeningStudy(studyId(session.color, session.family.id, session.variation), outcome));
    recordPractice(outcome.ok);
    setSession({ ...session, bookEnd: session.sans.length, recorded: true, message: null, reveal: null });
  }, [session, tree]);

  // Opponent's reply in theory: one of the known moves, at random (the most followed come back more often).
  useEffect(() => {
    if (!session || !tree || finished || userToMove || session.bookEnd !== null) return;
    const current = nodeAt(tree, session.sans);
    if (!current?.children.length) return;
    const length = session.sans.length;
    const timer = window.setTimeout(() => {
      const reply = pickReply(current, Math.random, lastDefense.current);
      if (!reply) return;
      if (current.uniform) lastDefense.current = reply.san;
      playBoardSound(soundKindForMove(reply.san));
      setSession((state) => (state && state.sans.length === length ? { ...state, sans: [...state.sans, reply.san], message: null, reveal: null } : state));
    }, REPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [session, tree, finished, userToMove, playBoardSound]);

  // After the theory, Stockfish plays the opposing side; it waits while you look at earlier moves.
  useEffect(() => {
    if (!session || finished || userToMove || session.bookEnd === null || session.view !== null) return;
    const length = session.sans.length;
    let cancelled = false;
    void (async () => {
      let san: string | null = null;
      try {
        const [evaluation] = await Promise.all([evaluateFen(fen, REPLY_DEPTH, lease), new Promise((resolve) => window.setTimeout(resolve, REPLY_DELAY_MS))]);
        const uci = evaluation.pv[0];
        if (uci) san = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
      } catch {
        // Engine unavailable: any legal move keeps the game alive.
      }
      if (cancelled) return;
      if (!san) san = chessNow.moves()[0] ?? null;
      if (!san) return;
      const played = san;
      playBoardSound(soundKindForMove(played));
      setSession((state) => (state && state.sans.length === length ? { ...state, sans: [...state.sans, played], message: null } : state));
    })();
    return () => { cancelled = true; };
  }, [session, finished, userToMove, fen, chessNow, playBoardSound]);

  /** The move played leaves theory: we say so, then Stockfish compares with the book move (never confusing mate and centipawns). */
  function judgeDeviation(played: string, book: string, token: number) {
    void (async () => {
      try {
        const after = (san: string) => { const chess = new Chess(fen); chess.move(san); return chess.fen(); };
        const [mine, theirs] = await Promise.all([evaluateFen(after(played), EVAL_DEPTH, lease), evaluateFen(after(book), EVAL_DEPTH, lease)]);
        if (judging.current !== token || mine.mate !== null || theirs.mate !== null) return;
        // The scores are from the opponent's point of view (to move after the move): they are flipped to speak only of your side.
        const gap = (-theirs.scoreCp - -mine.scoreCp) / 100;
        const text = gap <= 0.3
          ? L(`Stockfish juge ton coup ${played} jouable (écart de ${formatNumber(Math.max(0, gap))} pion(s)) : ce n'est simplement pas la ligne étudiée.`, `Stockfish rates ${played} as playable (gap of ${formatNumber(Math.max(0, gap))} pawn(s)): it is just not the line you are studying.`)
          : gap <= 1
            ? L(`Stockfish préfère le coup de la théorie : ton coup ${played} coûte environ ${formatNumber(gap)} pion(s).`, `Stockfish prefers the book move: ${played} costs about ${formatNumber(gap)} pawn(s).`)
            : L(`Ton coup ${played} est une vraie erreur : environ ${formatNumber(gap)} pion(s) de moins que ${book}.`, `${played} is a real mistake: about ${formatNumber(gap)} pawn(s) worse than ${book}.`);
        setSession((state) => (state && judging.current === token && state.message ? { ...state, message: { ...state.message, text: `${state.message.text} ${text}` } } : state));
      } catch {
        // No numerical comparison: the theory message is enough.
      }
    })();
  }

  function play(from: string, to: string): boolean {
    if (!session || !userTurn) return false;
    let move;
    try { move = new Chess(shownFen).move({ from, to, promotion: "q" }); } catch { return false; }
    const length = session.sans.length;
    if (session.bookEnd !== null || !node) {
      playBoardSound(soundKindForMove(move.san));
      // From an earlier position, the moves that followed are dropped and the game goes on from this one.
      setSession({ ...session, sans: [...session.sans.slice(0, view), move.san], view: null, ended: false, message: null, reveal: null });
      return true;
    }
    if (node.children.some((child) => child.san === move.san)) {
      playBoardSound(soundKindForMove(move.san));
      setSession({ ...session, sans: [...session.sans, move.san], hint: 0, message: null, reveal: null });
      return true;
    }
    const book = mainMove(node)!.san;
    const options = node.children.slice(0, 3).map((child) => child.san);
    const listed = options.length > 1 ? L(`les coups de la théorie ici : ${options.join(", ")}`, `book moves here: ${options.join(", ")}`) : L(`la théorie joue ${book}`, `the book move is ${book}`);
    const idea = openingIdea(session.altTree ? familyOf(nameAt(tree!, session.sans) ?? "") : session.family.id);
    const token = ++judging.current;
    setSession({
      ...session, errors: session.errors + 1, reveal: book,
      message: { tone: "warning", text: L(`${move.san} sort de la théorie de ${openingName(nameAt(tree!, session.sans) ?? session.family.id)} : ${listed}.${idea ? ` ${idea}` : ""}`, `${move.san} leaves the theory of ${openingName(nameAt(tree!, session.sans) ?? session.family.id)}: ${listed}.${idea ? ` ${idea}` : ""}`) },
    });
    if (session.sans.length === length) judgeDeviation(move.san, book, token);
    return false;
  }

  // Every line of the book (the collections only gather them again): where the opponent turns when he varies his play.
  const otherLines = useMemo<BookLine[]>(() => (families ?? []).filter((family) => !family.collection).flatMap((family) => family.lines), [families]);

  const input = useMoveInput({ fen: shownFen, enabled: userTurn, onMove: play });

  function begin(family: BookFamily, variation: string | null, side: Color, varied = vary) {
    setSelected(null);
    const own = variation === null ? family.lines : family.variations.find((candidate) => candidate.id === variation)?.lines ?? family.lines;
    const altTree = varied && !family.collection && Math.random() < VARY_CHANCE ? variedTree(otherLines, own, side) : null;
    setSession({ family, variation, color: side, sans: [], bookEnd: null, errors: 0, hint: 0, reveal: null, message: null, extra: 0, ended: false, recorded: false, altTree, view: null });
  }

  // Book move to show (hint or after a mistake): origin and arrival squares.
  const bookStep = useMemo(() => {
    if (!node || !userTurn) return null;
    const best = mainMove(node);
    if (!best) return null;
    try { const move = new Chess(fen).move(best.san); return { san: move.san, from: move.from, to: move.to }; } catch { return null; }
  }, [node, userTurn, fen]);

  let squareStyles: Record<string, CSSProperties> = {};
  if (session) {
    const last = view > 0 ? lastMoveFromFen(shownFen, steps[view - 1].uci) : null;
    squareStyles = mergeSquareStyles(lastMoveSquareStyles(last), checkSquareStyles(shownFen));
    if (bookStep && session.reveal) squareStyles = mergeSquareStyles(mergeSquareStyles(squareStyles, moveHintSquareStyles(bookStep.from)), moveHintSquareStyles(bookStep.to));
    else if (bookStep && session.hint >= 1) squareStyles = mergeSquareStyles(squareStyles, moveHintSquareStyles(bookStep.from));
    squareStyles = mergeSquareStyles(squareStyles, interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets));
  } else {
    squareStyles = interactionSquareStyles(annotatedSquares, null, []);
  }

  const matedKing = useMemo(() => matedKingSquare(fen), [fen]);
  const shownMatedKing = useMemo(() => matedKingSquare(shownFen), [shownFen]);
  const mateReaction = useMateReaction(Boolean(shownMatedKing), shownFen, color);
  const orientation = color === "b" ? "black" : "white";

  // Stockfish judges the displayed position (score from White's point of view): it feeds Galahad's verdict at the end of the exercise.
  const reference = useReferenceEval(session && !matedKing ? fen : null, EVAL_DEPTH);
  const mateScore = matedKing ? whitePovScore(-100000, fen) : undefined;
  const freshScore = mateScore ?? (reference ? whitePovScore(reference.scoreCp, fen) : undefined);

  const board = (
    <>
      <AccessibleChessboard
        options={{
          ...BASE_BOARD_OPTIONS, id: "opening",
          pieces,
          position: shownFen,
          boardOrientation: orientation,
allowDragging: userTurn,
          canDragPiece: canDragSideToMove(shownFen),
          showAnimations: boardIsMeasurable("opening"),
          squareStyles,
          onPieceDrag: ({ square }) => { clearAnnotations(); if (square) input.showLegalMoves(square); },
          onPieceDragCancel: input.clearSelection,
          onPieceDrop: withPieceReturn(({ sourceSquare, targetSquare }) => userTurn && targetSquare !== null && input.handleDrop(sourceSquare, targetSquare)),
          onSquareClick: ({ square }) => { clearAnnotations(); if (userTurn) input.handleSquareClick(square); },
          onSquareRightClick: ({ square }) => { input.clearSelection(); toggleSquareAnnotation(square); },
        }}
      />
      {shownMatedKing && <VerdictBadge square={shownMatedKing} orientation={orientation} classification="checkmate" />}
    </>
  );

  if (drilling) return <MyTraining stage={stage} scope={drilling} backLabel={L("Ouvertures", "Openings")} onBack={onBack} onExit={() => { setDrilling(false); setStudy(loadOpeningStudy()); }} />;

  if (session && tree) {
    const { family } = session;
    const current = nameAt(tree, session.sans) ?? family.id;
    // Against a varied opponent, the opening is only known once he has chosen: the reply that follows your first move.
    const chosenOnBoard = !session.altTree || session.sans.length >= 2;
    const followed = session.altTree ? (chosenOnBoard ? familyOf(current) : null) : family.id;
    const idea = followed ? openingIdea(followed) : undefined;
    const inBook = session.bookEnd === null;
    const userScore = freshScore === undefined ? undefined : color === "w" ? freshScore : -freshScore;
    // The move to answer is the opponent's; at the end of the theory, the invitation to play freely comes first.
    const threat = userTurn && view > 0 && (session.bookEnd === null || view > session.bookEnd) ? opponentThreat(fens[view - 1], steps[view - 1].san) : null;
    let coach: { text: string; tone?: "neutral" | "success" | "warning"; mood?: "neutral" | "happy" | "doubtful" | "hint" };
    if (finished) {
      const theory = session.errors === 0 ? L("Théorie sans faute.", "Theory without a mistake.") : L(`${session.errors} erreur(s) ou indice(s) dans la théorie : rejoue-la pour la fixer.`, `${session.errors} mistake(s) or hint(s) in the theory: play it again to fix it.`);
      const verdict = userScore === undefined ? L("Stockfish évalue la position…", "Stockfish is evaluating the position…") : L(`Stockfish juge la position ainsi : ${positionVerdict(userScore)}.`, `Stockfish's verdict on the position: ${positionVerdict(userScore)}.`);
      coach = { text: `${L(`Fin de l'exercice sur ${openingName(current)}.`, `End of the exercise on ${openingName(current)}.`)} ${theory} ${verdict}${idea ? ` ${idea}` : ""}`, tone: session.errors === 0 ? "success" : "neutral", mood: session.errors === 0 ? "happy" : "neutral" };
    } else if (inBook && session.hint >= 2 && bookStep) {
      coach = { text: givenMove(shownFen, bookStep.san) };
    } else if (session.message) {
      coach = { text: session.message.text, tone: "warning", mood: "doubtful" };
    } else if (threat) {
      coach = { text: threat };
    } else if (!inBook) {
      coach = { text: L(`Tu connais la ligne : ${openingName(current)}. Maintenant, joue librement : Stockfish te répond.`, `You know the line: ${openingName(current)}. Now play freely: Stockfish answers.`) };
    } else if (!chosenOnBoard) {
      coach = { text: L(`Avec les ${camp(color)}, ton adversaire varie son jeu : il peut sortir de l'ouverture que tu travailles. Joue la théorie contre ce qu'il choisit.`, `As ${camp(color)}, your opponent varies his play: he may leave the opening you are working on. Play the book against what he picks.`) };
    } else if (!session.sans.length) {
      coach = { text: L(`${openingName(family.id)}, avec les ${camp(color)} : ${idea ?? "joue les coups de la théorie, l'adversaire répond seul et ne joue pas toujours la même chose."}`, `${openingName(family.id)}, as ${camp(color)}: ${idea ?? "play the book moves. Your opponent answers on their own and does not always play the same thing."}`) };
    } else {
      coach = { text: `${L(`Théorie : ${openingName(current)}.`, `Theory: ${openingName(current)}.`)} ${sideToMoveLine(color)}` };
    }
    const stripItems = lineStripItems(steps.map((step) => step.san), { view, onSelect: inBook ? () => {} : (next) => setSession({ ...session, view: next === steps.length ? null : next }) });
    const status = !atEnd
      ? (userTurn ? L("Retour en arrière : essaie un autre coup", "Stepped back: try another move") : L("Coups précédents", "Earlier moves"))
      : finished ? "" : userTurn ? (inBook ? L(`Coup ${Math.floor(session.sans.length / 2) + 1} : joue la théorie`, `Move ${Math.floor(session.sans.length / 2) + 1}: play the book`) : "\u00a0") : L("L'adversaire joue…", "Your opponent is playing…");
    return (
      <div className="theme-exercises calc-session trap-session opening-session">
        <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
        <SessionHeading
          title={followed ? openingName(followed) : L("L'adversaire varie son jeu", "The opponent varies his play")}
          subtitle={`${session.altTree ? L("Jeu varié", "Varied play") : variationLabel(session.variation)} · ${inBook ? L("théorie", "theory") : L("jeu libre", "free play")}`}
          action={<ExploreButton fen={shownFen} orientation={orientation} past={fens.slice(0, view)} />}
        />
        <CoachSays white={color === "w"} text={coach.text} tone={coach.tone} mood={coach.mood} reaction={mateReaction} />
        <div className="trap-practice">
          {status && <p className="calc-hint">{status}</p>}
          <div className="trap-practice-bar">
            {/* In theory there is nothing to browse; in free play, the same arrows as everywhere else. */}
            <MoveStripBar
              label={L("Coups joués", "Moves played")}
              items={stripItems}
              previous={inBook ? undefined : { disabled: view === 0, onStep: () => stepRef.current(-1), repeat: () => stepRef.current(-1) }}
              next={inBook ? undefined : { disabled: atEnd, onStep: () => stepRef.current(1), repeat: () => stepRef.current(1) }}
            />
          </div>
          <div className="calc-choices" ref={actionsRef}>
            {!finished && inBook && (
              <HintButton
                given={session.hint}
                total={2}
                solution={session.hint === 1}
                title={session.hint === 0 ? L("Indice : la pièce à jouer (I)", "Hint: the piece to move (I)") : session.hint === 1 ? L("Indice suivant : voir le coup (I)", "Next hint: show the move (I)") : undefined}
                disabled={!userTurn || session.hint >= 2}
                onClick={() => setSession({ ...session, hint: Math.min(2, session.hint + 1) as 1 | 2, errors: session.errors + (session.hint === 1 ? 1 : 0) })}
              />
            )}
            {!finished && !inBook && <button type="button" className="tertiary-button" title={L("Arrêter ici et connaître le verdict de Stockfish", "Stop here and get Stockfish's verdict")} onClick={() => setSession({ ...session, ended: true, view: null })}><Flag size={16} aria-hidden="true" />{L("Terminer", "Finish")}</button>}
            {finished && <button type="button" className="primary-button" onClick={() => begin(family, session.variation, color)}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Play again")}</button>}
            {finished && !over && <button type="button" className="secondary-button" onClick={() => setSession({ ...session, ended: false, view: null, extra: Math.max(session.extra, freePlayed - FREE_PLIES + 1) + FREE_PLIES })}><FastForward size={16} aria-hidden="true" />{L("Continuer", "Keep playing")}</button>}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- choice of the opening */
  const now = Date.now();
  const query = plain(search.trim());
  const all = families ?? [];
  const matches = (family: BookFamily) => plain(family.id).includes(query) || plain(openingName(family.id)).includes(query);
  // The favourites come first (those worth a review before the others, each group alphabetical), each with its side and variation; their family is not listed a second time.
  const byName = (a: BookFamily, b: BookFamily) => openingName(a.id).localeCompare(openingName(b.id), undefined, { sensitivity: "base" });
  const hearted = listed.openings.flatMap((favorite) => {
    const family = all.find((candidate) => candidate.id === favorite.family);
    return family && (!query || matches(family)) ? [{ family, favorite }] : [];
  }).sort((a, b) => Number(openingToReview(b.favorite, study, now)) - Number(openingToReview(a.favorite, study, now))
    || byName(a.family, b.family) || a.favorite.color.localeCompare(b.favorite.color) * -1);
  // Reviews due (most overdue first): they are not a block of their own, the opening's row says “Review” instead of “Choose”.
  const dueList = dueStudies(study, now).flatMap((id) => {
    const [side, familyId, variation] = id.split("|");
    const family = all.find((candidate) => candidate.id === familyId);
    return family && (side === "w" || side === "b") ? [{ id, family, side: side as Color, variation: variation === "*" ? null : variation }] : [];
  });
  const dueFor = (family: BookFamily, favorite: OpeningFavorite | null) =>
    dueList.find((entry) => entry.family.id === family.id && (!favorite || entry.variation === favorite.variation)) ?? dueList.find((entry) => entry.family.id === family.id) ?? null;
  // Families with a review due come first, even outside the featured ones.
  const others = (query ? all.filter(matches) : all.filter((family) => FEATURED.has(family.id) || dueFor(family, null)))
    .sort((a, b) => Number(Boolean(dueFor(b, null))) - Number(Boolean(dueFor(a, null))))
    // The collections of defences are not openings: they have their own block above the list (a hearted one stays among the favourites).
    .filter((family) => !family.collection && !listed.openings.some((favorite) => favorite.family === family.id));
  const shown: Row[] = [...hearted, ...others.map((family) => ({ family, favorite: null }))].slice(0, 60);
  // Without a search, only the favourites and the reviews due are listed as such: the rest is folded by group, an opening outside the four groups keeping a row of its own.
  const inPlace = ({ family, favorite }: Row) => Boolean(query || favorite || dueFor(family, null));
  const first = shown.filter(inPlace);
  const rest = shown.filter((row) => !inPlace(row));
  const groups = groupIds.map((group) => ({ ...group, rows: rest.filter(({ family }) => group.families.has(family.id)) })).filter(({ rows }) => rows.length > 0);
  const ungrouped = rest.filter(({ family }) => !groupIds.some((group) => group.families.has(family.id)));
  const toggle = (favorite: OpeningFavorite) => setFavorites(toggleOpeningFavorite(favorite));
  const toggleTrap = (id: string) => setFavorites(toggleTrapFavorite(id));
  const toggleAllTraps = (ids: string[], on: boolean) => setFavorites(setTrapFavorites(ids, on));
  // The list is the same for both sides: the study state indicates, per side already worked, whether it is known or to be reviewed.
  const statusText = (family: BookFamily) => (["w", "b"] as const).map((side) => {
    const status = studyStatus(study, studyId(side, family.id, null), now);
    return status === "new" ? "" : ` · ${camp(side)} : ${status === "solid" ? L("apprise", "learned") : L("à revoir", "to review")}`;
  }).join("");
  const studied = Object.keys(study).length;
  const learned = learnedOpenings(study);

  const renderRow = ({ family, favorite: listedFavorite }: Row) => {
    // The row keeps its place; its star follows the favourites as they are now.
    const favorite = (listedFavorite ? favorites.openings.find((candidate) => favoriteId(candidate) === favoriteId(listedFavorite)) : favorites.openings.find((candidate) => candidate.family === family.id)) ?? null;
    const shownFavorite = favorite ?? listedFavorite;
    const mine: OpeningFavorite = shownFavorite ?? { color: familySide(family), family: family.id, variation: null };
    const due = dueFor(family, shownFavorite);
    const thumbId = `opening:${family.id}:${mine.variation ?? ""}`;
    return (
      <div key={listedFavorite ? favoriteId(listedFavorite) : family.id} className="opening-group">
      <article className="training-queue-item">
        <GameThumb key={thumbId} id={thumbId} pgn={namingMoves(family, mine.variation).join(" ")} flipped={mine.color === "b"} />
        {/* The whole row plays: a review when one is due, otherwise the opening's page. */}
        <QueueRowOpen label={`${due ? L("Revoir", "Review") : L("Jouer", "Play")} · ${openingName(family.id)}`} disabled={busy} onClick={due ? () => begin(due.family, due.variation, due.side) : () => { setListColor(mine.color); setSelected({ family, variation: mine.variation }); }}>
          <strong>{openingName(family.id)}</strong>
          <span>{shownFavorite ? `${camp(shownFavorite.color)} · ${variationLabel(shownFavorite.variation)}` : family.collection ? L(`tu joues 1.${family.collection} · ${family.variations.length} défenses au hasard`, `you play 1.${family.collection} · ${family.variations.length} defences at random`) : `${family.lines.length} ${L("lignes", "lines")}`}{statusText(family)}</span>
        </QueueRowOpen>
        <div className="training-queue-actions">
          <FavoriteButton on={Boolean(favorite)} name={openingName(family.id)} onToggle={() => toggle(mine)} />
        </div>
      </article>
      {favorite && <LinkedTraps varied={vary && !family.collection} traps={reachableTraps(favoriteLines(favorite, family), otherLines, vary && !family.collection)} hearted={favorites.traps} onToggle={toggleTrap} onToggleAll={toggleAllTraps} nested memoryKey={`traps-open:${favoriteId(favorite)}`} />}
      </div>
    );
  };

  return (
    <div className="theme-exercises">
      <GameThumbSprite />
      <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
      {/* Phone: the cards first, what the workshop is and its list under them. */}
      {!selected && !query && actions}
      {/* Once an opening is chosen, only its card remains: no counters nor favourites/reviews above it to wonder about. */}
      {!selected && <WorkshopHeading title={L("Apprendre une ouverture", "Learn an opening")} started={studied > 0}
        intro={L("Joue la théorie avec les Blancs ou les Noirs : l'adversaire répond, Galahad commente, puis Stockfish prend le relais.", "Play opening theory as White or Black: your opponent answers, Galahad comments, then Stockfish takes over.")}>
        <MasteryHeading kind="openings" learned={learned} total={null} due={dueList.length}
          label={L(`${learned} ouverture(s) apprise(s)`, `${learned} opening(s) learned`)} />
      </WorkshopHeading>}
      {/* The search stays right under the counters: its place does not depend on how many favourites or reviews there are. */}
      {!selected && <SearchField className="opening-search" value={search} onChange={setSearch} label={L("Chercher une ouverture", "Search an opening")} placeholder={L("Chercher une ouverture…", "Search an opening…")} clearLabel={L("Effacer la recherche", "Clear the search")} />}
      {/* The list’s setting comes right under the search, where the Traps tab has its side: switching tabs does not move it. */}
      {!selected && !query && favorites.openings.length > 0 && <OpponentVary value={vary} onChange={chooseVary} />}
      {!selected && !query && <FavoritesNote favorites={favorites} kind="openings" />}
      {selected ? (
        <div className="training-queue">
          <article className="training-queue-item" style={{ flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 220px" }}>
              <strong>{openingName(selected.family.id)} · {camp(listColor)}</strong>
              <span>{selected.family.collection ? L(`Tu joues 1.${selected.family.collection} : l'adversaire choisit une défense au hasard (jamais la même deux fois de suite) et Galahad ne l'annonce pas avant son premier coup. Choisis une variante pour t'entraîner contre une seule défense.`, `You play 1.${selected.family.collection}: the opponent picks a defence at random (never the same twice in a row) and Galahad does not announce it before the first reply. Pick a variation to train against a single defence.`) : openingIdea(selected.family.id) ?? L(`${selected.family.lines.length} ligne(s) dans la base : Galahad annonce le nom, le coup attendu et l'évaluation de Stockfish.`, `${selected.family.lines.length} line(s) in the base: Galahad gives the name, the expected move and Stockfish's evaluation.`)}</span>
            </div>
            {!selected.family.collection && <SideSelector value={listColor} onChange={setListColor} />}
            {!selected.family.collection && <OpponentVary value={vary} onChange={chooseVary} />}
            <label style={{ display: "grid", gap: 4, flex: "1 1 100%" }}>
              <span>{L("Variante", "Variation")}</span>
              <SelectField
                label={L("Variante", "Variation")}
                value={selected.variation ?? "*"}
                onChange={(value) => setSelected({ ...selected, variation: value === "*" ? null : value })}
                options={[
                  { value: "*", label: `${variationLabel(null)} · ${selected.family.lines.length}` },
                  ...selected.family.variations.map((variation) => ({ value: variation.id, label: `${variationLabel(variation.id)} · ${variation.lines.length}` })),
                ]}
              />
            </label>
            <div className="calc-choices" style={{ flex: "1 1 100%" }}>
              <button type="button" className="primary-button" disabled={busy} onClick={() => begin(selected.family, selected.variation, listColor)}><Play size={16} aria-hidden="true" />{L("Jouer", "Play")}</button>
              {/* The star keeps the side and the variation chosen above. */}
              <FavoriteButton
                on={favorites.openings.some((favorite) => favoriteId(favorite) === favoriteId({ color: listColor, family: selected.family.id, variation: selected.variation }))}
                name={openingName(selected.family.id)}
                onToggle={() => toggle({ color: listColor, family: selected.family.id, variation: selected.variation })}
              />
            </div>
          </article>
          <LinkedTraps varied={vary && !selected.family.collection} traps={reachableTraps(selected.variation === null ? selected.family.lines : selected.family.variations.find((variation) => variation.id === selected.variation)?.lines ?? selected.family.lines, otherLines, vary && !selected.family.collection)} hearted={favorites.traps} onToggle={toggleTrap} onToggleAll={toggleAllTraps} defaultOpen memoryKey={`traps-open:${selected.family.id}:${selected.variation ?? ""}`} />
        </div>
      ) : (
        <>
          {!families && <p className="training-footnote" role="status">{L("Chargement des ouvertures…", "Loading the openings…")}</p>}
          <div className="training-queue">
            {first.map(renderRow)}
            {/* Same header and same body as a family of endgames. */}
            {groups.map((group) => {
              const expanded = openGroups.has(group.id);
              const count = group.rows.filter(({ family }) => openingLearned(study, family.id)).length;
              return (
                <section key={group.id} className={`theme-group${expanded ? " is-open" : ""}`}>
                  <button type="button" className="theme-group-head has-chevron" aria-expanded={expanded} onClick={() => toggleGroup(group.id)}>
                    <span className="theme-picture" aria-hidden="true"><CentrePicture group={group.id} /></span>
                    <span className="theme-group-titles">
                      <strong>{group.label()}</strong>
                      <span>{L(`${count} apprise(s) sur ${group.rows.length}`, `${count} of ${group.rows.length} learned`)}</span>
                    </span>
                    {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  </button>
                  {expanded && (
                    <div className="theme-group-body">
                      <p className="theme-group-idea">{group.idea()}</p>
                      <button type="button" className="secondary-button" disabled={busy} title={`${L("Séance aléatoire", "Random session")} · ${group.label()}`} onClick={() => setDrilling(group.id)}>
                        <Play size={16} aria-hidden="true" />{tr("thx.session", { count: DRILL_ROUNDS })}
                      </button>
                      <div className="training-queue">{group.rows.map(renderRow)}</div>
                    </div>
                  )}
                </section>
              );
            })}
            {ungrouped.map(renderRow)}
            {families && !shown.length && <p className="training-footnote">{L("Aucune ouverture de ce nom.", "No opening with that name.")}</p>}
            {!query && families && <p className="training-footnote">{L("Les grandes ouvertures sont listées. Cherche un nom pour accéder aux autres.", "The main openings are listed. Search a name to reach the others.")}</p>}
          </div>
        </>
      )}
    </div>
  );
}
