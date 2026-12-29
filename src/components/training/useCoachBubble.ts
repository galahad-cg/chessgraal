import { useMemo, useState } from "react";
import { endgamePlan } from "../../lib/endgamePlan";
import { Chess, type Square } from "chess.js";
import { frenchSan } from "../../lib/reviewFormat";
import { L } from "../../lib/hints/core";
import { isQuietExplanation, motifHint, pieceHint, type LineStep } from "../../lib/hints";
import { motifLesson, motifNote, punishNote, recurringMotifNote } from "../../lib/tacticThemes";
import { adviceFor } from "../../lib/coachAdvice";
import { openingPrincipleNote } from "../../lib/openingPrinciples";
import { endgamePrincipleNote } from "../../lib/endgamePrinciples";
import { ENDGAME_DRAW_MOVES } from "../../lib/endgames";
import { ASSISTED_HINT_LEVEL, type HintLevel } from "../../lib/adaptive";
import type { MoveClass, ReviewMove } from "../../lib/types";
import { moodForVerdict, toneForVerdict, type CoachEntry, type CoachMood } from "./ExerciseFeedback";
import { sideToMoveLine } from "./exerciseConstants";
import { ENGINE_SCORE_LINE, themeIsNews, type ExerciseContext } from "./exerciseHelpers";
import type { Tentative, WrongAttempt } from "./exerciseTypes";

/** What Galahad says: spoken hint, move message, opponent's question or welcome, with his mood and tone. */
export function useCoachBubble({
  move, context, fen, message, checking, finished, showSolution, exploring, exploreVerdicts, exploreView, wrong, verdict, tentative,
  hintLevel, currentStepFen, stepExpectedUci, inMateSequence, stepIndex, mateMovesRemaining, lessonTip, asksQuestion, questionLine, retried, lineIndex, lineSteps,
  quizAsk = null, quizStatus = null, quizPrefix = null, quizRule = null,
}: {
  /** Galahad's multiple-choice question as long as the answer has not been given: “Que répond l’adversaire ?” after a refused move, “Quel est le thème tactique ?” after a success. */
  quizAsk?: string | null;
  /** Progress line under the question (moves already shown, remark): displayed separately, without rewriting the bubble. */
  quizStatus?: string | null;
  /** Verdict on this answer (“Non, pas Fxc3.”), placed before the move message. */
  quizPrefix?: string | null;
  /** The rule to remember, under the refusal message. */
  quizRule?: string | null;
  move: ReviewMove;
  context: ExerciseContext | undefined;
  fen: string;
  message: string;
  checking: boolean;
  finished: boolean;
  showSolution: boolean;
  exploring: boolean;
  exploreVerdicts: Record<number, MoveClass>;
  exploreView: number;
  wrong: WrongAttempt | null;
  verdict: MoveClass | null;
  tentative: Tentative | null;
  hintLevel: HintLevel;
  currentStepFen: string;
  stepExpectedUci: string | null;
  inMateSequence: boolean;
  stepIndex: number;
  mateMovesRemaining: number | null;
  lessonTip: string | null;
  asksQuestion: boolean;
  questionLine: string;
  retried: boolean;
  lineIndex: number | null;
  lineSteps: LineStep[] | null | undefined;
}) {
  const hintTexts = useMemo(() => {
    // Past an endgame's first move, the saved best move belongs to the start position: without the engine's line, no move to point at.
    const bestUci = stepExpectedUci ?? (move.endgame && stepIndex > 0 ? undefined : move.bestUci ?? move.pv?.[0]);
    // An endgame's first hint recalls the plan of the material on the board before the motif of the move.
    const plan = move.endgame ? endgamePlan(currentStepFen, move.endgame.goal) : null;
    // Only this hint gives the length of the mate; a mate in 1 is already named by the motif.
    const mateLeft = move.endgame || move.repertoire ? null : mateMovesRemaining ?? (stepIndex === 0 ? move.evalBeforeMate : null);
    const mateLength = mateLeft && mateLeft > 1 ? L(`Il y a un mat en ${mateLeft}.`, `There is a mate in ${mateLeft}.`) : null;
    return {
      motif: [plan, mateLength, bestUci && motifHint(currentStepFen, bestUci, move.pv)].filter(Boolean).join(" ") || null,
      piece: bestUci ? pieceHint(currentStepFen, bestUci) : null,
    };
  }, [currentStepFen, stepExpectedUci, move, stepIndex, mateMovesRemaining]);
  // The coach “says” the requested hint; any new message (move played, solution…) takes the floor again.
  const [hintSpeech, setHintSpeech] = useState(false);
  // Forgotten during the render, not in an effect: a deferred effect could wipe a hint asked as soon as the message appeared.
  const [spokenUnder, setSpokenUnder] = useState(message);
  if (spokenUnder !== message) {
    setSpokenUnder(message);
    setHintSpeech(false);
  }
  const saysHint = hintSpeech && hintLevel > 0 && !checking;
  // Three steps (levels 2 and 3: level 1, the tour, is no longer offered): the theme, the piece to play, then the solution (button).
  const hintSpeechText = (hintLevel === 3 ? hintTexts.piece : hintTexts.motif) ??L("Le meilleur coup n’est pas disponible dans l’analyse enregistrée.", "The best move is not available in the saved analysis.");

  // Short hook phrase from the coach depending on the exercise's state.
  // The reaction (hook, expression, colour) depends on the type of move: mate detour, inaccuracy, mistake or blunder.
  const wrongKind: "offline" | "inaccuracy" | "mistake" | "blunder" | null = !wrong
    ? null
    : wrong.offLine
      ? "offline"
      : verdict === "blunder" || verdict === "mistake"
        ? verdict
        : "inaccuracy";
  // Best move played with a knight: exclusive reaction (“mischievous” expression + little gallop), unless the move has nothing spectacular.
  const knightSquare = tentative?.uci.slice(2, 4) as Square | undefined;
  const playedPiece = finished && (verdict === "best" || !verdict) && knightSquare ? new Chess(fen).get(knightSquare) : undefined;
  const bestWithKnight = playedPiece?.type === "n" && playedPiece.color === move.color && !isQuietExplanation(message);
  // A mate detour is judged like an inaccuracy; mood and tone come from the same rules as the Review and the Position.
  const wrongClass = wrongKind === "offline" ? "inaccuracy" : wrongKind;
  const coachMood: CoachMood | undefined = saysHint
    ? "hint"
    : bestWithKnight
      ? "knight"
      : wrongClass
        ? moodForVerdict(wrongClass)
        : showSolution && !finished
          ? "neutral"
          : undefined;
  // Game mode: the colour follows the verdict of the displayed last move by the player (or the one before if we are looking at the opponent's reply).
  const exploreVerdict = exploring ? exploreVerdicts[exploreView] ?? exploreVerdicts[exploreView - 1] : undefined;
  const coachTone: CoachEntry["tone"] = saysHint ? "neutral" : exploring ? toneForVerdict(exploreVerdict) : finished ? "success" : toneForVerdict(wrongClass);

  // Welcome text from the coach as long as he has nothing else to say: the theme, the board already shows the rest. “Calcul” stays quiet: all exercises come from a mistake, this title would teach nothing. A theme already announced at the previous exercise too.
  const whiteToMove = currentStepFen.split(" ")[1] === "w";
  // A draw to hold counts its moves: the endgame is held after ENDGAME_DRAW_MOVES of them.
  const drawSteps = move.endgame?.goal === "draw" ? L(` sur ${ENDGAME_DRAW_MOVES}`, ` of ${ENDGAME_DRAW_MOVES}`) : "";
  const introText = [
    // An endgame's title (“Défense Philidor : la 6e rangée”) gives the solution: it is displayed only once the move is found.
    move.endgame ? L(`Finale théorique · objectif : ${move.endgame.goal === "win" ? "gagner, jusqu’au mat" : `annuler, tenir ${ENDGAME_DRAW_MOVES} coups`}.`, `Theoretical endgame · goal: ${move.endgame.goal === "win" ? "win, all the way to mate" : `draw, hold for ${ENDGAME_DRAW_MOVES} moves`}.`) : "",
    move.repertoire ? L(`Ton répertoire${move.repertoire.opening ? ` · ${move.repertoire.opening}` : ""} : quel coup joues-tu ici ?${move.repertoire.fix ? ` Ton coup habituel (${move.repertoire.fix.played}) perd ${(move.repertoire.fix.lossCp / 100).toFixed(1)} pion(s) en moyenne.` : ""}`, `Your repertoire${move.repertoire.opening ? ` · ${move.repertoire.opening}` : ""}: which move do you play here?${move.repertoire.fix ? ` Your usual move (${move.repertoire.fix.played}) loses ${(move.repertoire.fix.lossCp / 100).toFixed(1)} pawn(s) on average.` : ""}`) : "",
    inMateSequence && !move.repertoire ? L(`Étape ${stepIndex + 1}${drawSteps} · trait aux ${whiteToMove ? "Blancs" : "Noirs"}.`, `Step ${stepIndex + 1}${drawSteps} · ${whiteToMove ? "White" : "Black"} to move.`) : "",
    context?.theme && context.theme.id !== "calculation" && themeIsNews(move.fenBefore, context.theme.id) ? L(`Thème : ${context.theme.title}.`, `Theme: ${context.theme.title}.`) : "",
  ].filter(Boolean).join(" ") || sideToMoveLine(whiteToMove ? "w" : "b");

  // What the coach is saying right now; replaced messages go into the history (without avatar).
  // The motif is said only once the position is solved: announced before, it would give the solution.
  // Then the opening or endgame principle that the solution applied, and the tactic that the game move offered to the opponent.
  // An exercise always comes from a mistake; without the rest of the game, the loss of time (piece moved again) cannot be judged.
  const motif = useMemo(() => {
    const punish = punishNote(move);
    const principle = openingPrincipleNote([move], 0, true) ?? endgamePrincipleNote([move], 0, true);
    // A fundamental endgame: the idea of the position, not a tactical motif.
    if (move.endgame) return move.endgame.idea;
    if (move.repertoire) return [move.repertoire.fix ? L(`Le moteur préfère ${move.bestSan} à ${move.repertoire.fix.played} : c’est le coup à jouer dans ton répertoire.`, `The engine prefers ${move.bestSan} to ${move.repertoire.fix.played}: it is the move to play in your repertoire.`) : "", move.repertoire.note].filter(Boolean).join(" ") || null;
    // One line per idea: the solution's motif, the principle, then what the mistake offered to the opponent.
    const lines = [motifNote(move), motifLesson(move), context?.motifs && recurringMotifNote(move, context.motifs), principle, punish, context?.theoryNote && frenchSan(context.theoryNote)].filter(Boolean);
    // Little to say: a tip about the move to play, if it illustrates a principle (the bubble stays short).
    if (lines.length < 2 && move.bestUci) lines.push(adviceFor(move.fenBefore, move.bestUci));
    return lines.filter(Boolean).join("\n") || null;
  }, [move, context?.theoryNote, context?.motifs]);
  const lessonText = lessonTip && context?.theme ? `${L("À retenir", "Key point")} · ${context.theme.title} — ${lessonTip}` : null;
  const bubble: CoachEntry = quizAsk
    ? { key: `quiz-${message}`, tone: coachTone, verdict: wrongKind === "offline" ? null : wrongKind, text: quizAsk, note: quizStatus && frenchSan(quizStatus) }
    : saysHint
    ? { key: `hint-${hintLevel}`, tone: "neutral", text: hintSpeechText, note: hintLevel === ASSISTED_HINT_LEVEL ? L("Avec cet indice, une réussite ne fait pas avancer la révision de cette position.", "With this hint, a success does not move this position’s review forward.") : null }
    : message
      ? { key: quizPrefix ? `${quizPrefix}${message}` : message, tone: coachTone, verdict: exploring ? exploreVerdict : wrongKind === "offline" ? null : wrongKind, text: quizPrefix ? `${quizPrefix}\n${message}` : message, note: [quizRule, lessonText ?? (showSolution || (finished && !exploring) ? motif : null)].filter(Boolean).join("\n") || null }
      : asksQuestion
        ? { key: `question-${move.fenBefore}`, tone: "neutral", text: questionLine, note: null }
        : { key: retried ? "retry" : `intro-${move.fenBefore}-${introText}`, tone: "neutral", text: retried ? sideToMoveLine(whiteToMove ? "w" : "b") : introText, note: null };
  // Last line “−1.31 pour toi, contre +0.62 avec le meilleur coup.”: displayed small, separate from the main text.
  const engineLine = ENGINE_SCORE_LINE.exec(bubble.text);
  // Step of the recommended line: the move as a title, then one reason per line.
  const mainText = engineLine ? bubble.text.slice(0, engineLine.index) : bubble.text;
  const stepOpening = lineIndex !== null ? lineSteps?.[lineIndex]?.text.split("\n")[0] : undefined;
  const stepHead = stepOpening && mainText.startsWith(`${stepOpening}\n`) ? stepOpening : null;
  const bubbleBody = stepHead ? mainText.slice(stepHead.length + 1) : mainText;
  return { bubble, coachMood, engineLine, stepHead, bubbleBody, setHintSpeech };
}
