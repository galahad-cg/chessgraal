import { useCoachBubble } from "./useCoachBubble";
import { LifeReactionContext, type LifeReactionValue } from "../review/GalahadReactions";
import { lifeFromScore } from "../../lib/galahadLife";
import { useExerciseSubmit } from "./useExerciseSubmit";
import { useExerciseBoardView } from "./useExerciseBoardView";
import { useExerciseControls } from "./useExerciseControls";
import { useExerciseState } from "./useExerciseState";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleHelp, Flag, Minus, X } from "lucide-react";
import { useReferenceEval } from "../PositionCoach";
import { blindSampled } from "../../lib/blindLine";
import { loadThreatReading, weakestAnswer } from "../../lib/threatReading";
import { whitePovScore } from "../../lib/reviewFormat";
import { L } from "../../lib/hints/core";
import { useIsMobile } from "../../lib/mobile";
import type { CSSProperties, ReactNode } from "react";
import { Chessboard } from "react-chessboard";
import { BASE_BOARD_OPTIONS, boardIsMeasurable } from "../../lib/boardTheme";
import { useSettings } from "../../hooks/useSettings";
import { hintSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../../lib/lastMove";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { ReviewPlayerProfile } from "../board/ReviewPlayerProfile";
import { CoachBubble, foldPoint, MoreLines, TermOpenContext, TypedText, type CoachAvatarAction } from "./ExerciseFeedback";
import BoardWorkspace from "../review/BoardWorkspace";
import { ARROW_COLORS, ArrowGlyph, LetterBadge } from "./OpponentChoices";
import ExerciseActions from "./ExerciseActions";
import { useExploreMode } from "./useExploreMode";
import type { Tentative } from "./exerciseTypes";
import ExerciseBoardOverlays from "./ExerciseBoardOverlays";
import type { ReviewMove } from "../../lib/types";
import { recordPracticeAttempt } from "../../lib/trainingQueue";
import { difficultyOf, positionKeyOf, type AttemptOutcome, type HintLevel } from "../../lib/adaptive";
import { recordAdaptiveAttempt } from "../../lib/adaptiveStore";
import { loadMateFadeStart, mateFadeMessage } from "../../lib/mateFade";
import { puzzleLevel, recordPuzzleAttempt, type PuzzleState } from "../../lib/puzzles";
import { ENDGAME_GOAL_LABELS, recordEndgameAttempt } from "../../lib/endgames";
import { recordRepertoireAttempt } from "../../lib/repertoire";
import { useLineCue, useSaid } from "./useLineCue";
import { ANSWER_KEYS, lineWalkthrough, lineWinsMaterial, type OpponentChoice } from "../../lib/hints";
import { soundKindForMove } from "../../lib/boardSound";
import { useBoardSound } from "../../hooks/useBoardSound";
import "./ExerciseAdaptive.css";
import { withPieceReturn } from "../../lib/pieceReturn";
import { useDragArrow } from "../../hooks/useDragArrow";
import { useStuckPieceGuard } from "../../lib/useStuckPieceGuard";
import { spokenLines } from "../../lib/speech";
import { type ExerciseContext } from "./exerciseHelpers";
import { alignCoachWithBoard, useCoachAsleep } from "./useCoachChat";
import { opponentTurn, yourTurn } from "./exerciseConstants";
import { useLinePunishments } from "./useLinePunishments";
import { useOpponentQuestion } from "./useOpponentQuestion";
import { useRefutationQuiz } from "./useRefutationQuiz";
import { useWhyQuiz } from "./useWhyQuiz";
import { useCandidateMoves } from "./useCandidateMoves";
import { useHintCooldown } from "./useHintCooldown";
import { useTermIllustration } from "./useTermIllustration";
import { useSolutionLine } from "./useSolutionLine";
import { useBlindLine } from "./useBlindLine";
import { useOpponentReply } from "./useOpponentReply";

export type { ExerciseContext };

/** Bubble that announces the mate (« Échec et mat (Dd8#) ! »): the mate sound is heard, Galahad does not also read it. */
const MATE_ANNOUNCEMENT = /^(Échec et mat|Checkmate)( \([^)]*\))? ?!?$/i;

export default function ExercisePanel({
  move,
  onClose,
  onAttemptRecorded,
  autoAdvance = false,
  finishesSession = false,
  renderInspectorContent,
  context,
  onNextSameTheme,
}: {
  move: ReviewMove;
  onClose: () => void;
  /** `firstTry`: succeeded with no failed attempt, no hint and no solution. */
  onAttemptRecorded?: (accepted: boolean, firstTry?: boolean) => void;
  autoAdvance?: boolean;
  /** Last exercise of the session (e.g. problem of the day): « Terminer » instead of « Suivant ». */
  finishesSession?: boolean;
  renderInspectorContent?: (content: ReactNode) => ReactNode;
  /** Names, captured pieces, last move and clocks of the original game (banners and board of the Review). */
  context?: ExerciseContext;
  /** Moves to another exercise of the same theme (outside a session); absent if there is none. */
  onNextSameTheme?: () => void;
  /** Leaves the exercise session in progress (present only during a session). */
}) {
  const { fen, setFen, message, setMessage, checking, setChecking, hintLevel, setHintLevel, showSolution, setShowSolution, solved, setSolved, boardKey, setBoardKey, verdict, setVerdict, wrong, setWrong, finished, setFinished, attemptScore, setAttemptScore, attemptStartedRef, attemptRecordedRef, currentStepFen, setCurrentStepFen, stepIndex, setStepIndex, stepExpectedUci, setStepExpectedUci, inMateSequence, mateMovesRemaining, setMateMovesRemaining, opponentReplyTimeoutRef } = useExerciseState(move);
  // Reading of the engine's line after « Solution »: index of the displayed half-move (-1 = starting position, null = no reading).
  const mobile = useIsMobile();
  const stuckPieceKey = useStuckPieceGuard();
  const [lineIndex, setLineIndex] = useState<number | null>(null);

  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  // Move tried by the player (for the last-move outline and the possible capture).
  const [tentative, setTentative] = useState<Tentative | null>(null);
  const { playBoardSound } = useBoardSound(true, 1.0);
  const playSound = (san: string, captured?: boolean) => playBoardSound(soundKindForMove(san, captured));
  // « Continuer la partie » mode (outside statistics): history, verdicts and engine of the free game.
  const explore = useExploreMode({ fen, color: move.color, checking, setFen, setTentative, setMessage, setChecking, clearAnnotations, playSound });
  const { exploring, setExploring } = explore;
  const exploreView = explore.view;
  const exploreVerdicts = explore.verdicts;
  const locked = Boolean(checking || (finished && !exploring) || wrong);
  // While the solution is being read, the board shows the line: it is not played on.
  const inputEnabled = !locked && !(showSolution && lineIndex !== null && lineIndex >= 0);
  const input = useMoveInput({ fen, enabled: inputEnabled, onMove: (from, to, promotion) => { void submitMove(from, to, promotion); return true; } });
  const { selectedSquare, legalTargets } = input;

  const settings = useSettings();
  const difficulty = useMemo(
    () => move.puzzle ? puzzleLevel(move.puzzle.rating) : move.endgame ? move.endgame.level : move.repertoire ? move.repertoire.level : difficultyOf({
      classification: move.classification,
      cpLoss: move.cpLoss,
      missedMate: move.tacticalMotifs?.some((motif) => motif.type === "missed-mate"),
    }),
    [move],
  );
  // Free exercise: a problem or an endgame from the offline bank is played without Galahad's questions (threats, checks and captures, theme, refutation, opponent's move to guess, blind calculation).
  // It stays there for the hints, the solution and the comments. Exercises drawn from your games keep all the support.
  const free = Boolean(move.puzzle || move.endgame);
  // A problem from the bank has its own rating and its own reviews: it counts neither in the training statistics nor in the queue.
  // A fundamental endgame too: its reviews are in its own tracking (`lib/endgames`).
  // A repertoire position too (`lib/repertoire`).
  const recordPractice = (ok: boolean) => { if (!move.puzzle && !move.endgame && !move.repertoire) recordPracticeAttempt(ok, move); };
  const recordAdaptive = (outcome: AttemptOutcome): PuzzleState | null => {
    if (move.puzzle) return recordPuzzleAttempt(move.puzzle, outcome);
    if (move.endgame) { recordEndgameAttempt(move.endgame, outcome); return null; }
    if (move.repertoire) { recordRepertoireAttempt(move.repertoire, outcome); return null; }
    recordAdaptiveAttempt(positionKeyOf(move), difficulty, outcome);
    return null;
  };
  // « Que veut l'adversaire ? »: once per exercise, without preventing direct play.
  const dragArrow = useDragArrow();
  const arrowFrom = useRef<string | null>(null);
  const pieceDragRef = useRef<(square: string | null) => void>(() => {});
  const { retry: retryQuestion, refused: refusedAsk, weakness, asksWeakness, weaknessLine, answerWeakness, question, questionLine, questionAnswered, setQuestionAnswered, revealFor, asksQuestion, askInput, isAskPiece, askTargets, answerQuestion, reveal, dismissReveal } = useOpponentQuestion({ move, fen, inMateSequence, hintLevel, message, checking, finished, showSolution, hasWrong: wrong !== null, exploring, stepIndex, showArrows: settings.showArrows, setMessage });
  const { quiz, asking: asksRefutation, answerQuiz, quizPrefix, quizRule, quizQuestion } = useRefutationQuiz({ wrong, fen, message, enabled: !free });
  // « Tes échecs et tes prises ? »: after « Que veut l'adversaire ? » (and its weakness), before the first move.
  const hintWait = useHintCooldown(hintLevel, wrong !== null, `${stepIndex}-${boardKey}`);
  // « Rien d'immédiat »: the only choice without a move, in the bar under the board; the other answers are played on the board.
  // A–D answers under the board: A–C have an arrow (in the icon's colour), D is « the other », unnamed.
  const answerButtons = asksQuestion && question
    ? question.choices.map((choice, index) => ({ choice, key: ANSWER_KEYS[index] })).filter(({ choice }, index) => (!choice.uci || settings.showArrows) && !refusedAsk.includes(index)).map(({ choice, key }) => ({
      key,
      label: key,
      icon: choice.uci ? <ArrowGlyph uci={choice.uci} orientation={move.color === "w" ? "white" : "black"} color={ARROW_COLORS[question.choices.indexOf(choice)]} size={18} /> : <CircleHelp size={16} aria-hidden="true" />,
      onClick: () => { setHoveredPick(null); answerQuestion(choice); },
      onHover: choice.uci ? (on: boolean) => setHoveredPick(on ? question.choices.indexOf(choice) : null) : undefined,
    }))
    : [];
  const candidates = useCandidateMoves({ move, fen, message, setMessage, mobile, cued: !!question, ready: !free && !asksQuestion && !asksWeakness && hintLevel === 0 && !checking && !finished && !showSolution && !wrong && !exploring && stepIndex === 0 && !tentative });
  const why = useWhyQuiz({ move, announced: context?.theme?.id, finished, exploring, showSolution, hintLevel, verdict, message });
  // As long as the refutation is to be found, the board does not show it: no red arrow, no marked squares, no exchange tally.
  const shownWrong = wrong && asksRefutation ? { ...wrong, refutationUci: null, marks: [], balance: null } : wrong;
  // After « Réessayer », the player already knows the position: no need to present it again.
  const [retried, setRetried] = useState(false);
  const orientation =
    move.color === "w" ? "white" : "black";

  // Exercises always play the sound, regardless of the Review setting (original behaviour).

  // Line recommended by the engine: available after « Solution » and after a success, to browse move by move.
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
  const { pieces, captured, squareStyles, matedKing } = useExerciseBoardView({ pieceTheme: settings.pieceTheme, move, context, fen, tentative, exploring, wrong: shownWrong, finished, showSolution, verdict, currentStepFen, lineSteps, lineStartFen, lineIndex, annotatedSquares, selectedSquare, legalTargets });
  // Displayed position = checkmate: Galahad reacts as in the Review (victory if he mated, fall if he is mated).
  const mateReaction = useMemo<LifeReactionValue | null>(() => {
    if (!matedKing) return null;
    const won = fen.split(" ")[1] !== move.color;
    return { life: lifeFromScore(whitePovScore(-100000, fen), move.color), effect: { kind: won ? "won" : "mated", text: null, at: Date.now() } };
  }, [matedKing, fen, move.color]);
  // Hint 3: the square of the piece to play stays circled as long as the position is not solved.
  const hintedFrom = hintLevel >= 3 && !showSolution && !finished && !wrong ? (stepExpectedUci ?? move.bestUci ?? move.pv?.[0])?.slice(0, 2) : undefined;
  const hintedBase = hintedFrom ? mergeSquareStyles(squareStyles, hintSquareStyles(hintedFrom)) : squareStyles;
  // « Où est sa faiblesse ? »: the proposed pieces can be clicked, the hand cursor says so.
  // Hovering an A–D button lights up its piece's square in the same way.
  const [hoveredPick, setHoveredPick] = useState<number | null>(null);
  const pickHalo = (index: number): CSSProperties => ({ boxShadow: `inset 0 0 0 4px ${ARROW_COLORS[index]}`, backgroundColor: `color-mix(in srgb, ${ARROW_COLORS[index]} 28%, transparent)` });
  const hintedSquareStyles = asksWeakness && weakness
    ? mergeSquareStyles(hintedBase, Object.fromEntries(weakness.choices.flatMap((choice, index) => choice.square ? [[choice.square, { cursor: "pointer", "--pick": ARROW_COLORS[index], ...(hoveredPick === index ? pickHalo(index) : {}) } as CSSProperties]] : [])))
    : hintedBase;
  // Bubble term touched (fork, pin, discovery…): the move is played on the board and its arrows are drawn there.
  const { termShown, onTermOpen } = useTermIllustration({ fen, lineSteps, lineIndex, lineStartFen, tentative, finished, wrong, currentStepFen, expectedUci: stepExpectedUci ?? move.bestUci ?? move.pv?.[0], playBoardSound });
  // Reading of the recommended line: one half-move at a time, with the arrows or the keyboard.
  // Blind calculation: after « Quel est le thème tactique ? », the continuation of the right move, without moving the pieces.
  // Weak point (the least successful continuation calculation): the step comes back more often.
  const blindOften = useMemo(() => weakestAnswer(loadThreatReading()) === "visualize", [move]);
  const blind = useBlindLine({ steps: !free && blindSampled(move, blindOften) ? solutionSteps : null, mobile, arrowsKnown: candidates.introduced, lead: why.prefix, message, setMessage, ready: finished && !exploring && !showSolution && verdict === "best" && !why.asking && lineIndex === null && !wrong });
  // Arrow exercises (checks and captures, blind calculation): on desktop, only right click draws; on mobile, dragging.
  const arrowsOnly = candidates.asking || blind.asking || asksQuestion;
  // « Que répond l'adversaire ? »: the answers are also arrows; drawing one (right click or long press) chooses it.
  const quizByArrow = asksRefutation && settings.showArrows && !arrowsOnly;
  const { lineFloor, showLineStep, exitLine, predicting, predictInput } = useSolutionLine({ lineSteps, askGuess: !free && !(finished && !showSolution), known: blind.revealed, lineStartFen, lineIndex, setLineIndex, fen, tentative, message, wrong, finished, showSolution, verdict, punishments, mobile, setFen, setTentative, setMessage, clearAnnotations, playSound });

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

  /** Starting position: that of the exercise, or a faded mate in N of which Galahad first plays the opening moves (according to the review series). */
  function resetStart() {
    const start = loadMateFadeStart(move);
    setFen(start?.fen ?? move.fenBefore);
    setCurrentStepFen(start?.fen ?? move.fenBefore);
    setStepIndex(start?.stepIndex ?? 0);
    setStepExpectedUci(start?.expectedUci ?? move.bestUci ?? move.pv?.[0] ?? null);
    setMateMovesRemaining(start?.mateLeft ?? null);
    setTentative(start ? { uci: start.lastUci, capture: null } : null);
    setMessage(start ? mateFadeMessage(move, start) : "");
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
    setAttemptScore(null);
    attemptStartedRef.current = Date.now();
    attemptRecordedRef.current = false;
    // New exercise from the same position (another game): the input does not reset by itself.
    input.clearSelection();
    input.cancelPromotion();
    clearAnnotations();
  }, [move.ply, move.fenBefore, move.bestUci, move.pv]);

  const scheduleOpponentReply = useOpponentReply({ timeoutRef: opponentReplyTimeoutRef, setFen, setCurrentStepFen, setStepIndex, setStepExpectedUci, setMateMovesRemaining, setTentative, setMessage, setChecking, playSound });

  const [lessonTip, setLessonTip] = useState<string | null>(null);
  useEffect(() => { if (!wrong) setLessonTip(null); }, [wrong]);
  const { submitMove } = useExerciseSubmit({ move, context, locked, showSolution, lineIndex, exploring, explorePlay: explore.play, currentStepFen, stepIndex, stepExpectedUci, inMateSequence, hintLevel, question, questionAnswered, revealUnused: revealFor === null, tentative, attemptStartedRef, attemptRecordedRef, opponentReplyTimeoutRef, recordPractice, recordAdaptive, onAttemptRecorded, scheduleOpponentReply, playSound, setShowSolution, setFen, setBoardKey, setTentative, setChecking, setMessage, setVerdict, setAttemptScore, setFinished, setWrong, setPlayedPv, setLessonTip });

  const { revealSolution, restartExercise, undoWrongMove } = useExerciseControls({ move, resetStart, finished, hintLevel, currentStepFen, stepExpectedUci, opponentReplyTimeoutRef, attemptStartedRef, attemptRecordedRef, recordAdaptive, clearAnnotations, setFen, setBoardKey, setMessage, setFinished, setExploring, setVerdict, setWrong, setAttemptScore, setPlayedPv, setShowSolution, setHintLevel, setTentative, setRetried });

  const opponentColor = move.color === "w" ? "b" : "w";
  const players = context?.players;
  const nameOf = (color: "w" | "b") => (color === "w" ? players?.white || L("Blancs", "White") : players?.black || L("Noirs", "Black"));
  const ratingOf = (color: "w" | "b") => (color === "w" ? players?.whiteElo : players?.blackElo);
  const topName = nameOf(opponentColor);
  const topRating = ratingOf(opponentColor);
  const bottomName = nameOf(move.color);
  const bottomRating = ratingOf(move.color);

  const { bubble, coachMood, engineLine, stepHead, bubbleBody, setHintSpeech } = useCoachBubble({ move, context, fen, message, checking, finished, showSolution, exploring, exploreVerdicts, exploreView, wrong, verdict, tentative, hintLevel, currentStepFen, stepExpectedUci, inMateSequence, stepIndex, mateMovesRemaining, lessonTip, asksQuestion, questionLine, retried, lineIndex, lineSteps, quizAsk: asksRefutation ? quizQuestion : why.asking ? why.question : asksWeakness ? weaknessLine : candidates.asking ? candidates.ask : blind.asking ? blind.ask : null, quizStatus: !asksRefutation && !why.asking && !asksWeakness ? candidates.asking ? candidates.status : blind.asking ? blind.status : null : null, quizPrefix: quizPrefix ?? why.prefix, quizRule });
  // Line budget: the end of the bubble (rest of the text, score, lesson) waits behind « Voir plus ».
  const foldedBody = (() => {
    const bodyLines = bubbleBody.split("\n");
    // The lesson (« À retenir », tip) always stays visible: it is what we want remembered.
    const blocks = [...bodyLines, ...(engineLine ? [engineLine[1]] : [])];
    const cut = foldPoint(blocks);
    if (cut >= blocks.length) return { visible: bubbleBody, folded: null };
    const nBody = bodyLines.length;
    return {
      visible: bodyLines.slice(0, cut).join("\n"),
      folded: {
        body: bodyLines.slice(cut).join("\n"),
        engine: engineLine && cut <= nBody ? engineLine[1] : "",
      },
    };
  })();
  // Galahad shows what he explains: the variation is played for the length of the sentence, without touching the exercise.
  const cueStep = lineIndex !== null && predicting === null && settings.showArrows ? lineSteps?.[lineIndex] : undefined;
  // A wrong answer shows the threat while it is being said; « À toi de jouer » then gives the board back, without arrows.
  const revealSaid = useSaid(revealFor && message === revealFor.text ? revealFor.text : null, settings.coachVoice && settings.showCoach);
  // While the arrows step follows, the explanation stays above its instruction (it would otherwise vanish before being read).
  useEffect(() => { if (revealSaid && !candidates.asking) setMessage(yourTurn()); }, [revealSaid]);
  const cue = useLineCue(cueStep && (punishments[cueStep.fen]?.cues ?? cueStep.cues), bubbleBody, settings.coachVoice && settings.showCoach);
  const asleep = useCoachAsleep(bubble.key, checking);
  // The answers to multiple-choice questions (refutation, weakness, « Quel est le thème tactique ? ») are not placed in the bubble: like the A–D ones, they go in the action bar (under Galahad on desktop, under the board on phone).
  const textAnswers = (choices: OpponentChoice[], onAnswer: (choice: OpponentChoice) => void, arrows = false, letters = false) => choices.map((choice, index) => ({
    key: ANSWER_KEYS[index],
    label: choice.text,
    text: true,
    badge: letters || (arrows && choices.some((choice) => choice.square !== undefined)),
    icon: letters ? <LetterBadge letter={ANSWER_KEYS[index]} color={ARROW_COLORS[index]} /> : arrows ? (choice.square ? <LetterBadge letter={ANSWER_KEYS[index]} color={ARROW_COLORS[index]} /> : choice.uci ? <ArrowGlyph uci={choice.uci} orientation={move.color === "w" ? "white" : "black"} color={ARROW_COLORS[index]} size={15} /> : <Minus size={15} strokeWidth={3} aria-hidden="true" />) : null,
    onClick: () => { setHoveredPick(null); onAnswer(choice); },
    onHover: choice.square || choice.uci ? (on: boolean) => setHoveredPick(on ? index : null) : undefined,
  }));
  const quizAnswers = asksRefutation && quiz ? textAnswers(quiz.choices, answerQuiz, settings.showArrows)
    : asksWeakness && weakness ? textAnswers(weakness.choices, answerWeakness, settings.showArrows)
    : why.asking && why.quiz ? textAnswers(why.quiz.choices, why.answerQuiz, false, true).filter((_, index) => !why.refused.includes(why.quiz!.choices[index].text))
    : answerButtons;

  // Presentation of the line: driven by a click on Galahad, like a Review variation — no separate strip on screen,
  // and no automatic reading: each half-move waits for the ‹ › arrows (or ← / →), as in the Review.
  // The invitation to click is in the tooltip under the avatar (once, see coachHint.ts): not also in Galahad's bubble.
  // Clickable Galahad: he opens the line on its first half-move; a second click closes it.
  const avatarAction: CoachAvatarAction | undefined = lineSteps && !asksRefutation && !why.asking && !asksWeakness && !blind.asking ? {
    active: lineIndex !== null,
    state: lineIndex !== null ? "playing" : "play",
    label: lineIndex !== null ? L("Fermer la ligne et revenir à la position", "Close the line and return to the position") : wrong?.refutation ? L("Voir la ligne qui le prouve", "See the line that proves it") : L("Voir la ligne recommandée", "See the recommended line"),
    onToggle: () => {
      if (lineIndex !== null) { exitLine(); return; }
      showLineStep(lineFloor);
    },
    // No arrows in the bubble: as in the Review, ‹ › and « Retour » are in the action bar.
  } : undefined;
  const lineStepRef = useRef({ prev: () => {}, next: () => {} });
  lineStepRef.current = { prev: () => showLineStep((lineIndex ?? 0) - 1), next: () => showLineStep((lineIndex ?? 0) + 1) };

  const inspectorContent = (
    <div className="exercise-inspector-body">
      {(inMateSequence || !autoAdvance) && (
        <div className="live-inspector-heading">
          <div>
            <span className="review-eyebrow">{move.repertoire ? L("RÉPERTOIRE", "REPERTOIRE") : inMateSequence ? (move.puzzle ? L("PROBLÈME", "PUZZLE") : L("MAT FORCÉ", "FORCED MATE")) : move.puzzle ? `${L("PROBLÈME", "PUZZLE")} ${move.puzzle.rating}` : move.endgame ? `${L("FINALE", "ENDGAME")} · ${ENDGAME_GOAL_LABELS[move.endgame.goal].toUpperCase()}` : `${L("NIVEAU", "LEVEL")} ${difficulty}`}</span>
            {inMateSequence && <h3>{move.puzzle || move.repertoire ? L("Trouve la suite", "Find the follow-up") : L("Séquence de mat forcé", "Forced mate sequence")}</h3>}
          </div>
          {!autoAdvance && (
            <button type="button" className="secondary-button" onClick={onClose}><X size={16} aria-hidden="true" />{L("Fermer", "Close")}</button>
          )}
        </div>
      )}
      <ExerciseActions
        containerRef={actionsRef}
        mobile={mobile}
        line={lineSteps ? { steps: lineSteps, index: lineIndex, floor: lineFloor, startFen: lineStartFen, show: showLineStep, exit: exitLine, previous: () => lineStepRef.current.prev(), next: () => lineStepRef.current.next() } : null}
        exploring={exploring}
        explore={{ view: exploreView, length: explore.length, go: explore.goTo, previous: () => explore.stepRef.current.prev(), next: () => explore.stepRef.current.next() }}
        checking={checking}
        asksQuestion={asksQuestion}
        candidatesOpen={candidates.asking}
        step={question ? (asksQuestion ? 1 : candidates.available ? (candidates.asking ? 2 : candidates.answered && !finished && !solved && !wrong && !showSolution ? 3 : null) : questionAnswered && !asksWeakness && !finished && !solved && !wrong && !showSolution ? 2 : null) : null}
        withArrows={candidates.available}
hintLevel={hintLevel}
        hintWait={hintWait}
        showSolution={showSolution}
        wrong={wrong}
        finished={finished}
        solved={solved}
        inMateSequence={inMateSequence}
        autoAdvance={autoAdvance}
        finishesSession={finishesSession}
        onHint={() => {
          if (hintLevel < 3) { setHintLevel((level) => (level === 0 ? 2 : level + 1) as HintLevel); setHintSpeech(true); return; }
          if (wrong) undoWrongMove();
          revealSolution();
        }}
        onRestart={restartExercise}
        onUndoWrong={undoWrongMove}
        onRetryQuiz={why.retry ?? retryQuestion}
        onConclude={() => {
          setFinished(true);
          setMessage(L("Séquence de mat validée !", "Mate sequence completed!"));
        }}
        onContinue={() => explore.start(tentative)}
        quizOpen={why.asking || blind.asking}
        onClose={onClose}
        onNextSameTheme={onNextSameTheme}
        answers={quizAnswers}
        answersLabel={asksRefutation ? L("Que répond l’adversaire ?", "How does your opponent reply?") : asksWeakness ? L("Où est sa faiblesse ?", "Where is their weakness?") : L("Quel est le thème tactique ?", "Which tactical theme is it?")}
        modeAction={candidates.asking ? { label: L("Valider", "Confirm"), icon: <Check size={16} aria-hidden="true" />, onClick: candidates.finish, disabled: !candidates.canFinish } : blind.asking ? { label: L("Voir la suite", "See the line"), icon: <Flag size={16} aria-hidden="true" />, onClick: blind.giveUp } : null}
      />

      {/* A single bubble at a time: it is replaced (and re-animated) at every new coach message. */}
      <div className="coach-chat" ref={alignCoachWithBoard} role="log" aria-live="polite" aria-label={L("Messages du coach", "Coach messages")}>
        <TermOpenContext.Provider value={onTermOpen}>
        <LifeReactionContext.Provider value={mateReaction}>
        <CoachBubble key={bubble.key} mood={coachMood} tone={bubble.tone} verdict={bubble.verdict} typing={checking} asleep={asleep} avatarStyle={settings.coachStyle} white={move.color === "w"} plain={!settings.showCoach} avatarAction={avatarAction} speech={bubble.text === opponentTurn() || bubble.text === yourTurn() || MATE_ANNOUNCEMENT.test(bubble.text) ? undefined : spokenLines(stepHead, bubbleBody)}>
          {foldedBody.visible && <TypedText className={stepHead ? "coach-step-body" : undefined} text={foldedBody.visible} />}
          {foldedBody.folded && (
            <MoreLines id={bubble.key}>
              {foldedBody.folded.body && <TypedText className="coach-engine" text={foldedBody.folded.body} />}
              {foldedBody.folded.engine && <p className="coach-engine">{foldedBody.folded.engine}</p>}
            </MoreLines>
          )}
          {!foldedBody.folded && engineLine && <p className="coach-engine">{engineLine[1]}</p>}
          {bubble.note && (
            <p className="coach-lesson">{bubble.note}</p>
          )}
        </CoachBubble>
        </LifeReactionContext.Provider>
        </TermOpenContext.Provider>
      </div>

    </div>
  );

  const revealed = (finished || Boolean(wrong)) && attemptScore !== null;
  // Variation browsed: the bar follows the displayed position (Stockfish, shared cache), instead of staying on the score of the move played.
  const followsBoard = revealed && lineIndex !== null;
  const followedMate = followsBoard ? matedKing : null;
  const followedEval = useReferenceEval(followsBoard && !followedMate ? fen : null, 12);
  const followedFresh = followedMate ? whitePovScore(-100000, fen) : followedEval ? whitePovScore(followedEval.scoreCp, fen) : undefined;
  const followedLast = useRef<number | undefined>(undefined);
  if (!followsBoard) followedLast.current = undefined;
  else if (followedFresh !== undefined) followedLast.current = followedFresh;
  const shownScore = followsBoard ? (followedFresh ?? followedLast.current ?? attemptScore ?? undefined) : attemptScore ?? undefined;

  // react-chessboard keeps the first `onPieceDrag` (hook dependencies: the position alone): we go through a ref to see the current state.
  pieceDragRef.current = (square: string | null) => {
    clearAnnotations();
    if (!square) return;
    dismissReveal();
    candidates.dismissArrows();
    if (predicting !== null) predictInput.showLegalMoves(square);
    // Arrow exercises: the arrow is drawn live during the drag, without legal moves.
    else if (asksQuestion && !isAskPiece(square)) return;
    else if (candidates.asking || blind.asking || isAskPiece(square)) dragArrow.begin(square);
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
          <Chessboard
            key={`${stuckPieceKey}-${boardKey}`}
            options={{
              ...BASE_BOARD_OPTIONS,
              pieces,
              position: termShown?.fen ?? cue?.fen ?? fen,
              boardOrientation: orientation,
              // Arrow exercises: on desktop, neither drag nor left click (right click only); on mobile, the drag.
              allowDragging: (inputEnabled || predicting !== null || blind.asking) && !cue && !termShown && !(arrowsOnly && !mobile),
              allowDrawingArrows: !arrowsOnly,
              // Opponent question: only his pieces can be dragged (to draw the arrow), yours do not move.
              canDragPiece: ({ square }) => !asksQuestion || (square !== null && isAskPiece(square)),
              allowDragOffBoard: false,
              showAnimations: boardIsMeasurable(),
              squareStyles: termShown ? lastMoveSquareStyles(lastMoveFromFen(termShown.fen, termShown.uci)) : cue ? {} : predictInput.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], predictInput.selectedSquare, predictInput.legalTargets)) : askInput.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], askInput.selectedSquare, askTargets)) : candidates.input.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], candidates.input.selectedSquare, candidates.input.legalTargets)) : blind.input.selectedSquare ? mergeSquareStyles(hintedSquareStyles, interactionSquareStyles([], blind.input.selectedSquare, blind.input.legalTargets)) : hintedSquareStyles,
              onPieceDrag: ({ square }) => pieceDragRef.current(square),
              onPieceDragCancel: () => dragArrow.end(),
              // Set as soon as input is by arrows (not only once the drag has started): otherwise the piece greys out and its copy appears for one render, hence a flicker.
              ...(arrowsOnly || dragArrow.active ? { draggingPieceStyle: { opacity: 0 }, draggingPieceGhostStyle: { opacity: 1 } } : {}),
              onSquareClick: ({ square }) => {
                clearAnnotations();
                dismissReveal();
                candidates.dismissArrows();
                // « Où est sa faiblesse ? »: clicking the piece answers, like the (A–D) button of the same piece.
                if (asksWeakness) { const choice = weakness?.choices.find((item) => item.square === square); if (choice) answerWeakness(choice); return; }
                if (predicting !== null) { predictInput.handleSquareClick(square); return; }
                if (candidates.asking) return;
                if (blind.asking) return;
                // Opponent question: neither click nor drag plays a move (neither his nor yours); the answer is a drawn arrow or an A–D button.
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
                // Refutation to find: drawing the arrow of one of the A–D answers chooses it, like the button.
                if (quizByArrow) { const choice = quiz?.choices.find((item) => item.uci === `${from}${square}`); if (choice) { setHoveredPick(null); answerQuiz(choice); } return; }
                if (arrowsOnly && from !== square) (asksQuestion ? askInput : candidates.asking ? candidates.input : blind.input).handleDrop(from, square);
              },
              onSquareRightClick: ({ square }) => {
                if (!arrowsOnly) toggleSquareAnnotation(square);
              },
              onPieceDrop: withPieceReturn(({ sourceSquare, targetSquare }) => { dragArrow.end(); return targetSquare !== null && (predicting !== null ? predictInput.handleDrop(sourceSquare, targetSquare) : candidates.asking ? candidates.input.handleDrop(sourceSquare, targetSquare) : blind.asking ? blind.input.handleDrop(sourceSquare, targetSquare) : isAskPiece(sourceSquare) ? askInput.handleDrop(sourceSquare, targetSquare) : asksQuestion ? false : input.handleDrop(sourceSquare, targetSquare)); }),
            }}
          />
          <ExerciseBoardOverlays
            orientation={orientation}
            showSolution={showSolution}
            lineIndex={lineIndex}
            expectedUci={stepExpectedUci ?? move.bestUci ?? move.pv?.[0]}
            wrong={shownWrong}
            arrowsEnabled={settings.showArrows}
            question={question}
            refusedChoices={refusedAsk}
            quizChoices={asksRefutation ? quiz?.choices : null}
            hoveredChoice={hoveredPick}
            weaknessChoices={asksWeakness ? weakness?.choices : null}
            candidateArrows={candidates.arrows}
            blindArrows={blind.arrows}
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
          inspector={renderInspectorContent
            ? renderInspectorContent(inspectorContent)
            : <aside className="exercise-inspector-content">{inspectorContent}</aside>}
        />
      </section>
    </section>
  );
}
