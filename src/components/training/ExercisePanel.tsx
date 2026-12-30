import { Chess } from "chess.js";
import { useCoachBubble } from "./useCoachBubble";
import { GestureHint } from "../review/ReviewInspectorParts";
import { loadSeenTips, markTipSeen } from "../../lib/gestureTips";
import { useExerciseSubmit } from "./useExerciseSubmit";
import { useExerciseBoardView } from "./useExerciseBoardView";
import { useExerciseControls } from "./useExerciseControls";
import { useExerciseState } from "./useExerciseState";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useMateReaction } from "../../hooks/useMateReaction";
import { L } from "../../lib/hints/core";
import { useIsMobile, useTouchGestures } from "../../lib/mobile";
import type { ReactNode } from "react";
import AccessibleChessboard from "../board/AccessibleChessboard";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, canDragSideToMove } from "../../lib/boardTheme";
import { useSettings } from "../../hooks/useSettings";
import { hintSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../../lib/lastMove";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { ReviewPlayerProfile } from "../board/ReviewPlayerProfile";
import { type CoachAvatarAction } from "./ExerciseFeedback";
import ExerciseCoachChat from "./ExerciseCoachChat";
import ExerciseHeading from "./ExerciseHeading";
import { answerButtons } from "./exerciseAnswers";
import { useFollowedEval } from "./useFollowedEval";
import BoardWorkspace from "../review/BoardWorkspace";
import ExerciseActions from "./ExerciseActions";
import { useExploreMode } from "./useExploreMode";
import { useShownLine } from "./useShownLine";
import type { Tentative } from "./exerciseTypes";
import ExerciseBoardOverlays from "./ExerciseBoardOverlays";
import type { ReviewMove } from "../../lib/types";
import { recordPracticeAttempt } from "../../lib/trainingQueue";
import { difficultyOf, positionKeyOf, type AttemptOutcome, type HintLevel } from "../../lib/adaptive";
import { needsRetry } from "../../lib/sessionRetry";
import { recordAdaptiveAttempt } from "../../lib/adaptiveStore";
import { keepPuzzleHints, puzzleLevel, recordPuzzleAttempt, seenPuzzleHints, type PuzzleState } from "../../lib/puzzles";
import { recordEndgameAttempt } from "../../lib/endgames";
import { recordRepertoireAttempt } from "../../lib/repertoire";
import { useLineCue } from "./useLineCue";
import { lineWalkthrough, lineWinsMaterial, type OpponentChoice } from "../../lib/hints";
import { soundKindForMove } from "../../lib/boardSound";
import { useBoardSound } from "../../hooks/useBoardSound";
import "./ExerciseAdaptive.css";
import { withPieceReturn } from "../../lib/pieceReturn";
import { useDragArrow } from "../../hooks/useDragArrow";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useStuckPieceGuard } from "../../lib/useStuckPieceGuard";
import { type ExerciseContext } from "./exerciseHelpers";
import { useCoachAsleep } from "./useCoachChat";
import { useLinePunishments } from "./useLinePunishments";
import { useOpponentQuestion } from "./useOpponentQuestion";
import { useRefutationQuiz } from "./useRefutationQuiz";
import { useWhyQuiz } from "./useWhyQuiz";
import { useCandidateMoves } from "./useCandidateMoves";
import { useHintCooldown } from "./useHintCooldown";
import { useTermIllustration } from "./useTermIllustration";
import { useSolutionLine } from "./useSolutionLine";
import { useOpponentReply } from "./useOpponentReply";

export type { ExerciseContext };

export default function ExercisePanel({
  move,
  onClose,
  onAttemptRecorded,
  onNeedsRetry,
  retry = false,
  onRetried,
  autoAdvance = false,
  sessionHeading,
  finishesSession = false,
  renderInspectorContent,
  context,
  onNextSameTheme,
  visible = true,
}: {
  move: ReviewMove;
  onClose: () => void;
  /** `firstTry`: succeeded with no failed attempt, no hint and no solution. */
  onAttemptRecorded?: (accepted: boolean, firstTry?: boolean) => void;
  /** Wrong move, solution shown or two hints used, once per exercise. */
  onNeedsRetry?: () => void;
  /** Second try of a position failed (or found with two hints) earlier in the session: it counts nowhere (statistics, rating, reviews). */
  retry?: boolean;
  /** The second try is over. */
  onRetried?: () => void;
  autoAdvance?: boolean;
  /** Name of the running session and the detail of this exercise; absent outside a session. */
  sessionHeading?: { title: string; subtitle?: string };
  /** Last exercise of the session (e.g. problem of the day): “Terminer” instead of “Suivant”. */
  finishesSession?: boolean;
  renderInspectorContent?: (content: ReactNode) => ReactNode;
  /** Names, captured pieces, last move and clocks of the original game (banners and board of the Review). */
  context?: ExerciseContext;
  /** Moves to another exercise of the same theme (outside a session); absent if there is none. */
  onNextSameTheme?: () => void;
  /** False while the Training screen is hidden: the phone back button must not act on it. */
  visible?: boolean;
}) {
  const { fen, setFen, message, setMessage, checking, setChecking, hintLevel, setHintLevel, showSolution, setShowSolution, solved, setSolved, boardKey, setBoardKey, verdict, setVerdict, wrong, setWrong, finished, setFinished, attemptScore, setAttemptScore, attemptStartedRef, attemptRecordedRef, currentStepFen, setCurrentStepFen, stepIndex, setStepIndex, stepExpectedUci, setStepExpectedUci, inMateSequence, mateMovesRemaining, setMateMovesRemaining, opponentReplyTimeoutRef } = useExerciseState(move);
  // Reading of the engine's line after “Solution”: index of the displayed half-move (-1 = starting position, null = no reading).
  const mobile = useIsMobile();
  const touch = useTouchGestures();
  const stuckPieceKey = useStuckPieceGuard();
  const [lineIndex, setLineIndex] = useState<number | null>(null);

  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  // Move tried by the player (for the last-move outline and the possible capture).
  const [tentative, setTentative] = useState<Tentative | null>(null);
  const { playBoardSound } = useBoardSound(true, 1.0);
  const playSound = (san: string, captured?: boolean) => playBoardSound(soundKindForMove(san, captured));
  // “Continuer la partie” mode (outside statistics): history, verdicts and engine of the free game.
  const explore = useExploreMode({ fen, color: move.color, checking, setFen, setTentative, setMessage, setChecking, clearAnnotations, playSound });
  const { exploring, setExploring } = explore;
  const exploreView = explore.view;
  const exploreVerdicts = explore.verdicts;
  const locked = Boolean(checking || (finished && !exploring) || wrong);
  // While the solution is being read, the board shows the line: it is not played on.
  const inputEnabled = !locked && !(showSolution && lineIndex !== null && lineIndex >= 0);
  const input = useMoveInput({ fen, enabled: inputEnabled, onMove: (from, to, promotion) => { void submitMove(from, to, promotion); return true; } });
  const { selectedSquare, legalTargets, captureTargets } = input;

  const settings = useSettings();
  const difficulty = useMemo(
    () => move.puzzle ? puzzleLevel(move.puzzle.rating) : move.endgame ? move.endgame.level : move.repertoire ? move.repertoire.level : difficultyOf({
      classification: move.classification,
      cpLoss: move.cpLoss,
      missedMate: move.tacticalMotifs?.some((motif) => motif.type === "missed-mate"),
    }),
    [move],
  );
  // Free exercise: a problem or an endgame from the offline bank is played without Galahad's questions (threats, checks and captures, theme, refutation, opponent's move to guess).
  // It stays there for the hints, the solution and the comments. Exercises drawn from your games keep all the support.
  const free = Boolean(move.puzzle || move.endgame);
  // A problem from the bank has its own rating and its own reviews: it counts neither in the training statistics nor in the queue.
  // A fundamental endgame too: its reviews are in its own tracking (`lib/endgames`).
  // A repertoire position too (`lib/repertoire`).
  const recordPractice = (ok: boolean) => { if (!move.puzzle && !move.endgame && !move.repertoire) recordPracticeAttempt(ok, move); };
  // A puzzle that comes back after a quit or an abandoned session: the hints seen then still count.
  const [hintsBefore] = useState(() => (move.puzzle ? seenPuzzleHints(move.puzzle.id) : 0));
  const countedHints = Math.max(hintLevel, hintsBefore) as HintLevel;
  const recordAdaptive = (outcome: AttemptOutcome): PuzzleState | null => {
    if (needsRetry(outcome)) onNeedsRetry?.();
    if (move.puzzle) return recordPuzzleAttempt(move.puzzle, outcome);
    if (move.endgame) { recordEndgameAttempt(move.endgame, outcome); return null; }
    if (move.repertoire) { recordRepertoireAttempt(move.repertoire, outcome); return null; }
    recordAdaptiveAttempt(positionKeyOf(move), difficulty, outcome);
    return null;
  };
  // Finished then started over: a replay, which counts nowhere (statistics, session, Galahad’s theme question).
  const [replayed, setReplayed] = useState(retry);
  // “Que veut l'adversaire ?”: once per exercise, without preventing direct play.
  const dragArrow = useDragArrow();
  const arrowFrom = useRef<string | null>(null);
  const pieceDragRef = useRef<(square: string | null) => void>(() => {});
  const { signal, signalOnPath, signalAnswered, asksSignal, signalLine, answerSignal, signalSquares, question, questionLine, questionAnswered, setQuestionAnswered, revealFor, asksQuestion, askInput, isAskPiece, askTargets, answerQuestion, reveal, dismissReveal } = useOpponentQuestion({ move, fen, inMateSequence, hintLevel, message, checking, finished, showSolution, hasWrong: wrong !== null, exploring, stepIndex, setMessage });
  const { quiz, asking: asksRefutation, answerQuiz, quizPrefix, quizRule, quizQuestion } = useRefutationQuiz({ wrong, fen, message, enabled: !free });
  // “Tes échecs et tes prises ?”: after “Que veut l'adversaire ?” (and the tactical signal), before the first move.
  const hintWait = useHintCooldown(hintLevel, wrong !== null, `${stepIndex}-${boardKey}`);
  // Phone, “Draw your checks and captures” step: a short demo until an arrow has been drawn (or the tip closed); Galahad then does not repeat the gesture.
  const [arrowTipSeen, setArrowTipSeen] = useState(() => loadSeenTips().has("arrows"));
  const dismissArrowTip = () => { if (!arrowTipSeen) setArrowTipSeen(markTipSeen("arrows").has("arrows")); };
  const tipTaught = useMemo(() => mobile && !arrowTipSeen, [move]); // eslint-disable-line react-hooks/exhaustive-deps
  const candidates = useCandidateMoves({ move, fen, message, setMessage, touch, tipTaught, skip: signalOnPath, cued: !!(question || signal), ready: !free && !asksQuestion && !asksSignal && hintLevel === 0 && !checking && !finished && !showSolution && !wrong && !exploring && stepIndex === 0 && !tentative });
  const why = useWhyQuiz({ move, replayed, announced: context?.theme?.id, signalled: signalAnswered ? signal?.theme : null, finished, exploring, showSolution, hintLevel, verdict, message });
  // As long as the refutation is to be found, the board does not show it: no red arrow, no marked squares, no exchange tally.
  const shownWrong = wrong && asksRefutation ? { ...wrong, refutationUci: null, marks: [], balance: null } : wrong;
  // After “Réessayer”, the player already knows the position: no need to present it again.
  const [retried, setRetried] = useState(false);
  const orientation =
    move.color === "w" ? "white" : "black";

  // Exercises always play the sound, regardless of the Review setting (original behaviour).

  // Line recommended by the engine: available after “Solution” and after a success, to browse move by move.
  // Another move as good as the analysis's (two best moves): the line starts from the move the player played, not from the other.
  const [playedPv, setPlayedPv] = useState<string[] | null>(null);
  const solutionSteps = useMemo(() => {
    if (!(showSolution || (finished && !exploring)) || inMateSequence) return null;
    const own = playedPv && !showSolution ? playedPv : null;
    const pv = own ?? move.pv;
    if (!pv || pv[0] !== (own ? own[0] : stepExpectedUci ?? move.bestUci) || !lineWinsMaterial(currentStepFen, pv)) return null;
    return lineWalkthrough(currentStepFen, pv, move.evalBeforeMate == null && !move.puzzle && !move.endgame && !move.repertoire ? move.evalBefore : null);
  }, [showSolution, finished, exploring, inMateSequence, move, stepExpectedUci, currentStepFen, playedPv]);
  // After a refused move that loses material: the engine's reply, to browse to see the loss.
  const lineSteps = wrong?.refutation?.steps ?? solutionSteps;
  const lineStartFen = wrong?.refutation?.fen ?? currentStepFen;
  // Captures that the opponent avoids in the line: the engine says what they would cost him, per position after his move.
  const punishments = useLinePunishments(lineSteps, lineStartFen, setMessage);
  const { pieces, captured, squareStyles, matedKing } = useExerciseBoardView({ pieceTheme: settings.pieceTheme, move, context, fen, tentative, exploring, wrong: shownWrong, finished, showSolution, verdict, currentStepFen, lineSteps, lineStartFen, lineIndex, annotatedSquares, selectedSquare, legalTargets, captureTargets });
  // Displayed position = checkmate: Galahad reacts as in the Review (victory if he mated, fall if he is mated).
  const mateReaction = useMateReaction(Boolean(matedKing), fen, move.color);
  // Hint 3: the square of the piece to play stays circled as long as the position is not solved.
  const hintedFrom = hintLevel >= 3 && !showSolution && !finished && !wrong ? (stepExpectedUci ?? move.bestUci ?? move.pv?.[0])?.slice(0, 2) : undefined;
  const hintedBase = hintedFrom ? mergeSquareStyles(squareStyles, hintSquareStyles(hintedFrom)) : squareStyles;
  // Hovering an answer button lights up what it stands for on the board.
  const [hoveredPick, setHoveredPick] = useState<number | null>(null);
  // After “Vois-tu un signal tactique ?”, the pieces concerned are circled.
  const hintedSquareStyles = signalSquares.reduce((styles, square) => mergeSquareStyles(styles, hintSquareStyles(square)), hintedBase);
  // Bubble term touched (fork, pin, discovery…): the move is played on the board and its arrows are drawn there.
  const { termShown, onTermOpen } = useTermIllustration({ fen, lineSteps, lineIndex, lineStartFen, tentative, finished, wrong, currentStepFen, expectedUci: stepExpectedUci ?? move.bestUci ?? move.pv?.[0], playBoardSound });
  // Reading of the recommended line: one half-move at a time, with the arrows or the keyboard.
  // Arrow exercises (checks and captures): with a mouse, only right click draws; with a finger, dragging.
  const arrowsOnly = candidates.asking || asksQuestion;
  // “Que répond l'adversaire ?”: the answers are also arrows; drawing one (right click or long press) chooses it.
  const quizByArrow = asksRefutation && !arrowsOnly;
  const { lineFloor, showLineStep, exitLine } = useSolutionLine({ lineSteps, lineStartFen, lineIndex, setLineIndex, fen, tentative, message, wrong, finished, showSolution, verdict, punishments, touch, setFen, setTentative, setMessage, clearAnnotations, playSound });
  // For “Explore”: what led to the position on the board (the game, the moves of the exercise, the line being read).
  const past = useShownLine(
    [...(context?.lead ?? []), move.fenBefore],
    termShown?.fen ?? fen,
    lineSteps && lineIndex !== null ? [lineStartFen, ...lineSteps.slice(0, lineIndex + 1).map((step) => step.fen)] : exploring ? explore.path() : undefined,
  );

  useEffect(() => {
    return () => {
      if (opponentReplyTimeoutRef.current !== null) {
        window.clearTimeout(opponentReplyTimeoutRef.current);
      }
    };
  }, []);

  // Action buttons: each key triggers the displayed button that declares it.
  const actionsRef = useRef<HTMLDivElement>(null);
  useActionShortcuts(actionsRef);

  /** Back to the position of the exercise. */
  function resetStart() {
    setFen(move.fenBefore);
    setCurrentStepFen(move.fenBefore);
    setStepIndex(0);
    setStepExpectedUci(move.bestUci ?? move.pv?.[0] ?? null);
    setMateMovesRemaining(null);
    setTentative(null);
    setMessage("");
  }

  useEffect(() => {
    if (opponentReplyTimeoutRef.current !== null) {
      window.clearTimeout(opponentReplyTimeoutRef.current);
      opponentReplyTimeoutRef.current = null;
    }
    resetStart();
    setChecking(false);
    setHintLevel(0);
    setShowSolution(false);
    setFinished(false);
    setSolved(false);
    setExploring(false);
    setQuestionAnswered(false);
    setRetried(false);
    setReplayed(retry);
    setAttemptScore(null);
    attemptStartedRef.current = Date.now();
    attemptRecordedRef.current = retry;
    // New exercise from the same position (another game): the input does not reset by itself.
    input.clearSelection();
    input.cancelPromotion();
    clearAnnotations();
  }, [move.ply, move.fenBefore, move.bestUci, move.pv]);
  useEffect(() => { if (retry && finished) onRetried?.(); }, [finished]);

  const scheduleOpponentReply = useOpponentReply({ timeoutRef: opponentReplyTimeoutRef, setFen, setCurrentStepFen, setStepIndex, setStepExpectedUci, setMateMovesRemaining, setTentative, setMessage, setChecking, playSound });

  const [lessonTip, setLessonTip] = useState<string | null>(null);
  useEffect(() => { if (!wrong) setLessonTip(null); }, [wrong]);
  // Mate, stalemate or bare kings on the board: nothing left to play, so no “Continuer”.
  const gameOver = finished && new Chess(fen).isGameOver();
  const { submitMove } = useExerciseSubmit({ move, context, replayed, locked, showSolution, lineIndex, exploring, explorePlay: explore.play, currentStepFen, stepIndex, stepExpectedUci, inMateSequence, hintLevel: countedHints, question, questionAnswered, revealUnused: revealFor === null, tentative, attemptStartedRef, attemptRecordedRef, opponentReplyTimeoutRef, recordPractice, recordAdaptive, onAttemptRecorded, scheduleOpponentReply, playSound, setShowSolution, setFen, setBoardKey, setTentative, setChecking, setMessage, setVerdict, setAttemptScore, setFinished, setWrong, setPlayedPv, setLessonTip });

  const { revealSolution, restartExercise, undoWrongMove } = useExerciseControls({ move, resetStart, finished, hintLevel: countedHints, currentStepFen, stepExpectedUci, opponentReplyTimeoutRef, attemptStartedRef, attemptRecordedRef, recordAdaptive, clearAnnotations, setFen, setBoardKey, setMessage, setFinished, setExploring, setVerdict, setWrong, setAttemptScore, setPlayedPv, setShowSolution, setHintLevel, setTentative, setRetried, setReplayed });

  // Phone back while exploring: same as ↩. Armed one render later, to stay above the exercise’s own back when the screen is shown again.
  const [backArmed, setBackArmed] = useState(false);
  useEffect(() => { setBackArmed(visible && exploring); }, [visible, exploring]);
  useBackToClose(() => { if (!checking) restartExercise(); }, backArmed);

  const opponentColor = move.color === "w" ? "b" : "w";
  const players = context?.players;
  const nameOf = (color: "w" | "b") => (color === "w" ? players?.white || L("Blancs", "White") : players?.black || L("Noirs", "Black"));
  const ratingOf = (color: "w" | "b") => (color === "w" ? players?.whiteElo : players?.blackElo);
  const topName = nameOf(opponentColor);
  const topRating = ratingOf(opponentColor);
  const bottomName = nameOf(move.color);
  const bottomRating = ratingOf(move.color);

  const { bubble, coachMood, engineLine, stepHead, bubbleBody, setHintSpeech } = useCoachBubble({ move, context, fen, message, checking, finished, showSolution, exploring, exploreVerdicts, exploreView, wrong, verdict, tentative, hintLevel, currentStepFen, stepExpectedUci, inMateSequence, stepIndex, mateMovesRemaining, lessonTip, asksQuestion, questionLine, retried, lineIndex, lineSteps, quizAsk: asksRefutation ? quizQuestion : why.asking ? why.question : asksSignal ? signalLine : candidates.asking ? candidates.ask : null, quizStatus: !asksRefutation && !why.asking && !asksSignal ? candidates.asking ? candidates.status : null : null, quizPrefix: quizPrefix ?? why.prefix, quizRule });
  // Galahad points at what he explains with an arrow, for the length of the sentence; only the ‹ › move the pieces.
  const cueStep = lineIndex !== null ? lineSteps?.[lineIndex] : undefined;
  const cue = useLineCue(cueStep?.cues, bubbleBody, settings.coachVoice);
  const asleep = useCoachAsleep(bubble.key, checking);
  const letterAnswers = (choices: OpponentChoice[], onAnswer: (choice: OpponentChoice) => void) => answerButtons(choices, onAnswer, "letters", setHoveredPick);
  const writtenAnswers = (choices: OpponentChoice[], onAnswer: (choice: OpponentChoice) => void) => answerButtons(choices, onAnswer, "written", setHoveredPick);
  const quizAnswers = asksRefutation && quiz ? letterAnswers(quiz.choices, answerQuiz)
    : asksSignal && signal ? writtenAnswers(signal.choices, answerSignal)
    : why.asking && why.quiz ? writtenAnswers(why.quiz.choices, why.answerQuiz).filter((_, index) => !why.refused.includes(why.quiz!.choices[index].text))
    : asksQuestion && question ? letterAnswers(question.choices, answerQuestion)
    : [];

  // Presentation of the line: driven by a click on Galahad, like a Review variation — no separate strip on screen,
  // and no automatic reading: each half-move waits for the ‹ › arrows (or ← / →), as in the Review.
  // Clickable Galahad: he opens the line on its first half-move; a second click closes it.
  const avatarAction: CoachAvatarAction | undefined = lineSteps && !asksRefutation && !why.asking && !asksSignal ? {
    active: lineIndex !== null,
    state: lineIndex !== null ? "playing" : "play",
    label: lineIndex !== null ? L("Fermer la ligne et revenir à la position", "Close the line and return to the position") : wrong?.refutation ? L("Voir la ligne qui le prouve", "See the line that proves it") : L("Voir la ligne recommandée", "See the recommended line"),
    onToggle: () => {
      if (lineIndex !== null) { exitLine(); return; }
      showLineStep(lineFloor);
    },
    // No arrows in the bubble: as in the Review, ‹ › and “Retour” are in the action bar.
  } : undefined;
  const lineStepRef = useRef({ prev: () => {}, next: () => {} });
  lineStepRef.current = { prev: () => showLineStep((lineIndex ?? 0) - 1), next: () => showLineStep((lineIndex ?? 0) + 1) };

  const inspectorContent = (
    <div className="exercise-inspector-body">
      <ExerciseHeading past={past} fen={termShown?.fen ?? fen} orientation={orientation} move={move} inMateSequence={inMateSequence} autoAdvance={autoAdvance} heading={sessionHeading} onClose={onClose} />
      <ExerciseActions
        containerRef={actionsRef}
        mobile={mobile}
        touch={touch}
        line={lineSteps ? { steps: lineSteps, index: lineIndex, floor: lineFloor, startFen: lineStartFen, show: showLineStep, exit: exitLine, previous: () => lineStepRef.current.prev(), next: () => lineStepRef.current.next() } : null}
        exploring={exploring}
        explore={{ view: exploreView, length: explore.length, go: explore.goTo, previous: () => explore.stepRef.current.prev(), next: () => explore.stepRef.current.next() }}
        checking={checking}
        asksQuestion={asksQuestion}
        candidatesOpen={candidates.asking}
        step={question || signal ? (asksQuestion || asksSignal ? 1 : candidates.available ? (candidates.asking ? 2 : candidates.answered && !finished && !solved && !wrong && !showSolution ? 3 : null) : (question ? questionAnswered : signalAnswered) && !finished && !solved && !wrong && !showSolution ? 2 : null) : null}
        withArrows={candidates.available}
        hintLevel={hintLevel}
        hintWait={hintWait}
        showSolution={showSolution}
        wrong={wrong}
        finished={finished}
        solved={solved}
        inMateSequence={inMateSequence && !move.endgame}
        autoAdvance={autoAdvance}
        finishesSession={finishesSession}
        onHint={() => {
          if (hintLevel < 3) {
            const level = (hintLevel === 0 ? 2 : hintLevel + 1) as HintLevel;
            if (move.puzzle) keepPuzzleHints(move.puzzle.id, level);
            setHintLevel(level); setHintSpeech(true); return;
          }
          if (wrong) undoWrongMove();
          revealSolution();
        }}
        onRestart={restartExercise}
        onUndoWrong={undoWrongMove}
        onRetryQuiz={why.retry}
        onConclude={() => {
          setFinished(true);
          setMessage(L("Séquence de mat validée !", "Mate sequence completed!"));
        }}
        onContinue={move.endgame || gameOver ? undefined : () => explore.start(tentative)}
        quizOpen={why.asking}
        onClose={onClose}
        onNextSameTheme={onNextSameTheme}
        answers={quizAnswers}
        answersLabel={asksRefutation ? L("Que répond l’adversaire ?", "How does your opponent reply?") : asksSignal ? L("Vois-tu un signal tactique ?", "Do you see a tactical signal?") : L("Quel est le thème tactique ?", "Which tactical theme is it?")}
        modeAction={candidates.asking ? { label: L("Valider", "Confirm"), icon: <Check size={16} aria-hidden="true" />, onClick: candidates.finish, disabled: !candidates.canFinish } : null}
      />

      <ExerciseCoachChat bubble={bubble} mood={coachMood} engineLine={engineLine} stepHead={stepHead} bubbleBody={bubbleBody} typing={checking} asleep={asleep} white={move.color === "w"} avatarAction={avatarAction} onTermOpen={onTermOpen} mateReaction={mateReaction} />
    </div>
  );

  const revealed = (finished || Boolean(wrong)) && attemptScore !== null;
  const shownScore = useFollowedEval({ revealed, browsing: lineIndex !== null, mated: Boolean(matedKing), fen, attemptScore });

  // react-chessboard keeps the first `onPieceDrag` (hook dependencies: the position alone): we go through a ref to see the current state.
  pieceDragRef.current = (square: string | null) => {
    clearAnnotations();
    if (!square) return;
    dismissReveal();
    candidates.dismissArrows();
    // Arrow exercises: the arrow is drawn live during the drag, without legal moves.
    if (asksQuestion && !isAskPiece(square)) return;
    else if (candidates.asking || isAskPiece(square)) dragArrow.begin(square);
    else input.showLegalMoves(square);
  };

  return (
    <section
      className="exercise-panel exercise-panel-workspace review-layout highlights-mode"
      aria-label={L("Exercice", "Exercise")}
    >
      <section className="game-review-highlights">
        <BoardWorkspace
          orientation={orientation}
          evaluation={shownScore}
          masked={!revealed}
          maskedLabel={L("Évaluation masquée jusqu’à la réponse", "Evaluation hidden until you answer")}
          panelLabel={L("Plateau de l’exercice", "Exercise board")}
          top={
            <ReviewPlayerProfile
              name={topName}
              rating={topRating}
              color={opponentColor}
              captured={captured}
              clock={context?.clocks?.[opponentColor]}
              clockNote={context?.clocks?.note}
            />
          }
          bottom={
            <ReviewPlayerProfile
              name={bottomName}
              rating={bottomRating}
              color={move.color}
              captured={captured}
              clock={context?.clocks?.[move.color]}
              clockNote={context?.clocks?.note}
            />
          }
          board={<>
          <AccessibleChessboard
            key={`${stuckPieceKey}-${boardKey}`}
            // Arrows to draw: the keyboard enters them as moves, two squares.
            onKeySquare={candidates.asking ? candidates.input.handleSquareClick : asksQuestion ? askInput.handleSquareClick : undefined}
            options={{
              ...BASE_BOARD_OPTIONS, id: "exercise",
              pieces,
              position: termShown?.fen ?? fen,
              boardOrientation: orientation,
              // Arrow exercises: with a mouse, neither drag nor left click (right click only); with a finger, the drag.
              allowDragging: inputEnabled && !termShown && !(arrowsOnly && !touch),
              allowDrawingArrows: !arrowsOnly,
              // Opponent question: only his pieces can be dragged (to draw the arrow), yours do not move.
              canDragPiece: asksQuestion ? ({ square }) => square !== null && isAskPiece(square) : canDragSideToMove(fen),
              allowDragOffBoard: false,
              showAnimations: boardIsMeasurable("exercise"),
              squareStyles: termShown ? lastMoveSquareStyles(lastMoveFromFen(termShown.fen, termShown.uci)) : askInput.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], askInput.selectedSquare, askTargets, askInput.captureTargets)) : candidates.input.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], candidates.input.selectedSquare, candidates.input.legalTargets, candidates.input.captureTargets)) : hintedSquareStyles,
              onPieceDrag: ({ square }) => pieceDragRef.current(square),
              onPieceDragCancel: () => dragArrow.end(),
              // Set as soon as input is by arrows (not only once the drag has started): otherwise the piece greys out and its copy appears for one render, hence a flicker.
              ...(arrowsOnly || dragArrow.active ? { draggingPieceStyle: { opacity: 0 }, draggingPieceGhostStyle: { opacity: 1 } } : {}),
              onSquareClick: ({ square }) => {
                clearAnnotations();
                dismissReveal();
                candidates.dismissArrows();
                if (candidates.asking) return;
                // Opponent question: neither click nor drag plays a move (neither his nor yours); the answer is a drawn arrow or an answer button.
                if (asksQuestion) return;
                input.handleSquareClick(square);
              },
              // Right click held from one square to the other: the arrow is drawn live, then counts as the move played.
              onSquareMouseDown: ({ square }, event) => {
                if (quizByArrow && event.button === 2) { arrowFrom.current = square; return; }
                if (arrowsOnly && event.button === 2 && (!asksQuestion || isAskPiece(square))) { arrowFrom.current = square; dragArrow.begin(square); }
              },
              onSquareMouseUp: ({ square }, event) => {
                const from = arrowFrom.current;
                if (event.button !== 2 || !from) return;
                arrowFrom.current = null;
                // Refutation to find: drawing the arrow of an answer chooses it, like the button (the one left out is “?”).
                if (quizByArrow) { const uci = `${from}${square}`; const choice = quiz?.choices.find((item) => item.uci === uci) ?? (uci === wrong?.refutationUci ? quiz?.choices.find((item) => item.correct) : undefined); if (choice) { setHoveredPick(null); answerQuiz(choice); } return; }
                if (arrowsOnly && from !== square) (asksQuestion ? askInput : candidates.input).handleDrop(from, square);
              },
              onSquareRightClick: ({ square }) => {
                if (!arrowsOnly) toggleSquareAnnotation(square);
              },
              onPieceDrop: withPieceReturn(({ sourceSquare, targetSquare }) => { dragArrow.end(); if (candidates.asking && targetSquare && targetSquare !== sourceSquare) dismissArrowTip(); return targetSquare !== null && (candidates.asking ? candidates.input.handleDrop(sourceSquare, targetSquare) : isAskPiece(sourceSquare) ? askInput.handleDrop(sourceSquare, targetSquare) : asksQuestion ? false : input.handleDrop(sourceSquare, targetSquare)); }),
            }}
          />
          <ExerciseBoardOverlays
            orientation={orientation}
            showSolution={showSolution}
            lineIndex={lineIndex}
            expectedUci={stepExpectedUci ?? move.bestUci ?? move.pv?.[0]}
            wrong={shownWrong}
            question={question}
            quizChoices={asksRefutation ? quiz?.choices : null}
            hoveredChoice={hoveredPick}
            candidateArrows={candidates.arrows}
            asksQuestion={asksQuestion}
            dragArrow={dragArrow.uci}
            // The background of step 1 (the threat) stays visible for a moment, then fades as soon as the player starts drawing their moves.
            reveal={candidates.asking && (candidates.traced || dragArrow.uci) ? null : reveal}
            matedKing={matedKing}
            exploring={exploring}
            exploreVerdict={exploreVerdicts[exploreView]}
            tentative={tentative}
            cue={cue}
            termShown={termShown}
            finished={finished}
            verdict={verdict}
            promotion={input.pendingPromotion ? {
              square: input.pendingPromotion.to,
              color: input.pendingPromotion.color,
              orientation,
              pieces,
              onSelect: input.choosePromotion,
              onCancel: input.cancelPromotion,
            } : null}
          />
          </>}
          inspector={<>
            {mobile && candidates.asking && !arrowTipSeen && <GestureHint tip="arrows" onDismiss={dismissArrowTip} />}
            {renderInspectorContent
              ? renderInspectorContent(inspectorContent)
              : <aside className="exercise-inspector-content">{inspectorContent}</aside>}
          </>}
        />
      </section>
    </section>
  );
}
