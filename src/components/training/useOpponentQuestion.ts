import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { useMoveInput } from "../../hooks/useMoveInput";
import { exerciseQuestion, opponentTurnFen, type OpponentChoice } from "../../lib/hints";
import { L } from "../../lib/hints/core";
import { signalQuestion } from "../../lib/tacticSignals";
import { recordThreatAnswer } from "../../lib/threatReading";
import type { ReviewMove } from "../../lib/types";
import { nextQuestionLine } from "./exerciseHelpers";
import { yourTurn } from "./exerciseConstants";

/**
 * “Que veut l'adversaire ?”: once per exercise, without preventing direct play. We answer by choosing a move
 * of the opponent in the bubble or by drawing it on the board (the piece does not move: only its arrow stays).
 */
export function useOpponentQuestion({ move, fen, inMateSequence, hintLevel, message, checking, finished, showSolution, hasWrong, exploring, stepIndex, showArrows, setMessage }: {
  move: ReviewMove;
  fen: string;
  inMateSequence: boolean;
  hintLevel: number;
  message: string;
  checking: boolean;
  finished: boolean;
  showSolution: boolean;
  hasWrong: boolean;
  exploring: boolean;
  stepIndex: number;
  showArrows: boolean;
  setMessage: (message: string) => void;
}) {
  const question = useMemo(() => (inMateSequence || move.puzzle || move.endgame || move.repertoire ? null : exerciseQuestion(move.fenBefore)), [move.fenBefore, move.puzzle, move.endgame, move.repertoire, inMateSequence]);
  // The question names the opponent's colour: “Qu'est-ce que les Blancs aimeraient jouer ?”.
  const questionLine = useMemo(() => nextQuestionLine().replaceAll("{c}", L(move.color === "w" ? "Noirs" : "Blancs", move.color === "w" ? "Black" : "White")), [move.fenBefore, move.color]);
  const [questionAnswered, setQuestionAnswered] = useState(false);
  // Text of the wrong answer: the board shows the threat as long as Galahad says it, so until the next move.
  const [revealFor, setRevealFor] = useState<{ text: string; choice: OpponentChoice } | null>(null);
  const [shownTruth, setShownTruth] = useState<string | null>(null);
  // Wrong answers already given to this question (indexes in `question.choices`): “Réessayer” asks it again without them.
  const [refusedAt, setRefusedAt] = useState<{ fen: string; indexes: number[] }>({ fen: "", indexes: [] });
  const refused = refusedAt.fen === move.fenBefore ? refusedAt.indexes : [];
  // Arrow shown after the answer: it disappears as soon as the player touches a piece or the board.
  const [revealDismissed, setRevealDismissed] = useState(false);
  // Hint 1 already gives the threat: the question no longer has a reason to be.
  const asksQuestion = question !== null && !questionAnswered && hintLevel === 0 && !message && !checking && !finished && !showSolution && !hasWrong && !exploring && stepIndex === 0;
  // Answering by playing the opponent's move: the move is drawn as an arrow, the piece does not move.
  const askFen = useMemo(() => opponentTurnFen(fen), [fen]);
  const askBoard = useMemo(() => { try { return new Chess(askFen); } catch { return null; } }, [askFen]);
  const askInput = useMoveInput({
    fen: askFen,
    enabled: asksQuestion,
    onMove: (from, to) => {
      // A move outside the list is a wrong answer: only the move the opponent really aims at is right.
      if (!question) return false;
      const uci = `${from}${to}`;
      // An answer already refused is no longer offered: the move is ignored.
      if (question.choices.some((item, index) => item.uci === uci && refused.includes(index))) return false;
      // The real move, when it has no arrow, can also be played: it is the right answer “the other” (“?”).
      const hiddenTruth = "uci" in question.reveal && question.reveal.uci === uci && !question.choices.some((item) => item.uci === uci) ? question.choices.find((item) => item.correct) : undefined;
      answerQuestion(question.choices.find((item) => item.uci === uci) ?? hiddenTruth ?? { text: uci, correct: false, uci });
      return false;
    },
  });
  const askTurn = askFen.split(" ")[1];
  const isAskPiece = (square: string) => asksQuestion && askBoard?.get(square as Square)?.color === askTurn;
  const askTargets = askInput.selectedSquare ? askInput.legalTargets.filter((target) => question?.choices.some((item, index) => item.uci === `${askInput.selectedSquare}${target}` && !refused.includes(index))) : [];
  function answerQuestion(choice: OpponentChoice) {
    if (!question) return;
    // Right answer: it is the player's move, Galahad announces it. Not for “rien d’immédiat” (the question about its weakness takes up this text) nor for a mistake (the opponent's move is shown first, then “À toi de jouer”).
    // “Rien d’immédiat”: each wrong answer gets its own explanation (the piece it names), not the question's default.
    const base = choice.correct ? question.confirmed : question.kind === "calm" ? choice.revealed ?? question.revealed : question.revealed;
    const turn = move.color === "w" ? L("Trait aux Blancs.", "White to move.") : L("Trait aux Noirs.", "Black to move.");
    const text = choice.correct && question.kind !== "calm" ? `${base} ${turn} ${yourTurn()}` : base;
    // Only the first answer counts as a reading of the threat: a retry would otherwise inflate the stats.
    if (refused.length === 0) recordThreatAnswer(question.kind, choice.correct);
    const index = question.choices.indexOf(choice);
    if (!choice.correct && index >= 0) setRefusedAt({ fen: move.fenBefore, indexes: [...refused, index] });
    setQuestionAnswered(true);
    setRevealDismissed(false);
    setMessage(text);
    setRevealFor(choice.correct ? null : { text, choice });
    // “Un autre coup” (“?”): the right answer had no arrow, Galahad shows it now.
    setShownTruth(choice.correct && !choice.uci && "uci" in question.reveal ? text : null);
  }
  // Real move shown after the right answer “?”: the arrow is the colour of the right answers, not red like a missed threat.
  const reveal = question && showArrows && !revealDismissed ? (message === revealFor?.text ? (question.kind === "calm" && revealFor.choice.revealed ? revealFor.choice.reveal ?? null : question.reveal) : message === shownTruth ? { ...question.reveal, correct: true } : null) : null;

  // “Vois-tu un signal tactique ?” when nothing threatens: after a well-answered “Rien d’immédiat”, or straight away if the threat question does not arise.
  const signal = useMemo(() => (inMateSequence || move.puzzle || move.endgame || move.repertoire ? null : signalQuestion(move)), [move, inMateSequence]);
  const [signalAnswered, setSignalAnswered] = useState(false);
  const asksSignal = signal !== null && !signalAnswered && hintLevel === 0 && !checking && !finished && !showSolution && !hasWrong && !exploring && stepIndex === 0
    && (question ? question.kind === "calm" && questionAnswered && message === question.confirmed : !message);
  const signalLine = question
    ? L("Oui, rien d’immédiat. Et chez lui, vois-tu un signal tactique\u00a0?", "Yes, nothing immediate. And on their side, do you see a tactical signal?")
    : L("Rien d’immédiat ne te menace. Vois-tu un signal tactique chez lui\u00a0?", "Nothing immediate threatens you. Do you see a tactical signal on their side?");
  // The signal question is on this exercise's path (a wrong “Rien d’immédiat” leaves it): its answer shows what to strike,
  // so the checks-and-captures arrows would only draw the same thing again.
  const signalOnPath = signal !== null && (!question || (question.kind === "calm" && revealFor === null));
  function answerSignal(choice: OpponentChoice) {
    if (!signal) return;
    // Stored under the former “weakness” key: same habit, the history is kept.
    recordThreatAnswer("weakness", choice.correct, Date.now(), signal.theme);
    setSignalAnswered(true);
    setMessage(choice.correct ? signal.confirmed : signal.revealed);
  }
  // The pieces concerned stay marked as long as Galahad talks about them.
  const signalSquares = showArrows && signal && signalAnswered && (message === signal.confirmed || message === signal.revealed) ? signal.squares : [];
  // Retrying asks both questions again.
  const resetQuestions = (answered: boolean) => { setQuestionAnswered(answered); if (!answered) { setSignalAnswered(false); setRefusedAt({ fen: "", indexes: [] }); } };
  // “Réessayer” after a wrong answer, as long as nothing was played: the question is asked again without the refused choices.
  const retry = question !== null && questionAnswered && revealFor !== null && hintLevel === 0 && !checking && !finished && !showSolution && !hasWrong && !exploring && stepIndex === 0
    ? () => { setQuestionAnswered(false); setRevealFor(null); setShownTruth(null); setMessage(""); }
    : null;

  return { retry, refused, signal, signalOnPath, signalAnswered, asksSignal, signalLine, answerSignal, signalSquares, question, questionLine, questionAnswered, setQuestionAnswered: resetQuestions, revealFor, asksQuestion, askInput, isAskPiece, askTargets, answerQuestion, reveal, dismissReveal: () => setRevealDismissed(true) };
}
