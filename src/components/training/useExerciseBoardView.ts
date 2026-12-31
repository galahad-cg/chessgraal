import { useMemo } from "react";
import { boardPiecesForTheme, type BoardPieceTheme } from "../../lib/boardPieces";
import { CAPTURED_PIECE_ORDER, capturedPiecesFromFen, type CapturedPiecesByColor } from "../../lib/captured";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles, threatSquareStyles } from "../../lib/lastMove";
import { matedKingSquare } from "../../lib/exerciseSequence";
import type { LineStep } from "../../lib/hints";
import type { MoveClass, ReviewMove } from "../../lib/types";
import type { ExerciseContext } from "./exerciseHelpers";
import type { Tentative, WrongAttempt } from "./exerciseTypes";

/** What the exercise board displays: theme pieces, captured pieces, coloured squares (last move, check, threats, selection) and mated king. */
export function useExerciseBoardView({
  pieceTheme, move, context, fen, tentative, exploring, wrong, finished, showSolution, verdict, currentStepFen,
  lineSteps, lineStartFen, lineIndex, annotatedSquares, selectedSquare, legalTargets, captureTargets,
}: {
  pieceTheme: BoardPieceTheme;
  move: ReviewMove;
  context: ExerciseContext | undefined;
  fen: string;
  tentative: Tentative | null;
  exploring: boolean;
  wrong: WrongAttempt | null;
  finished: boolean;
  showSolution: boolean;
  verdict: MoveClass | null;
  currentStepFen: string;
  lineSteps: LineStep[] | null | undefined;
  lineStartFen: string;
  lineIndex: number | null;
  annotatedSquares: ReadonlyMap<string, string>;
  selectedSquare: string | null;
  legalTargets: readonly string[];
  captureTargets: readonly string[];
}) {
  const pieces = useMemo(() => boardPiecesForTheme(pieceTheme), [pieceTheme]);
  const baseCaptured = useMemo(() => {
    // Both sides capture, and several times: only the position knows what has fallen.
    if (exploring) return capturedPiecesFromFen(fen);
    const base = context?.captured ?? capturedPiecesFromFen(move.fenBefore);
    const result: CapturedPiecesByColor = { w: [...base.w], b: [...base.b] };
    if (tentative?.capture) {
      result[move.color].push(tentative.capture);
      result[move.color].sort((first, second) => CAPTURED_PIECE_ORDER.indexOf(first) - CAPTURED_PIECE_ORDER.indexOf(second));
    }
    return result;
  }, [context, move.fenBefore, move.color, tentative, exploring, fen]);
  const lastMoveStyles = useMemo(
    () => {
      // Exercise drawn from a game: the opponent's last move gives the answer away too quickly, so we do not mark it until the player has played. Problems and repertoire keep their set-up move.
      const hideOpponentMove = !tentative && !exploring && !move.puzzle && !move.repertoire && fen === move.fenBefore;
      return mergeSquareStyles(checkSquareStyles(fen), lastMoveSquareStyles(lastMoveFromFen(fen, tentative?.uci ?? (hideOpponentMove ? undefined : context?.previousMoveUci))));
    },
    [fen, tentative, context, exploring, move.puzzle, move.repertoire, move.fenBefore],
  );
  const squareStyles = useMemo(
    () => mergeSquareStyles(
      mergeSquareStyles(lastMoveStyles, threatSquareStyles((lineIndex === null ? wrong?.marks : undefined) ?? [])),
      interactionSquareStyles(annotatedSquares, selectedSquare, legalTargets, captureTargets),
    ),
    [selectedSquare, legalTargets, captureTargets, lastMoveStyles, annotatedSquares, wrong, lineIndex],
  );
  // While the line is being read, the pieces taken in the line are added to those of the displayed starting position.
  const captured = useMemo(() => {
    const current = lineSteps && lineIndex !== null && lineIndex >= 0 ? lineSteps[lineIndex] : null;
    if (!lineSteps || !current) return baseCaptured;
    const reference = capturedPiecesFromFen(wrong?.refutation ? lineStartFen : finished && !showSolution && verdict === "best" ? lineSteps[0].fen : currentStepFen);
    const now = capturedPiecesFromFen(current.fen);
    const result: CapturedPiecesByColor = { w: [...baseCaptured.w], b: [...baseCaptured.b] };
    for (const color of ["w", "b"] as const) {
      for (const type of CAPTURED_PIECE_ORDER) {
        const extra = now[color].filter((piece) => piece === type).length - reference[color].filter((piece) => piece === type).length;
        for (let index = 0; index < extra; index += 1) result[color].push(type);
      }
      result[color].sort((first, second) => CAPTURED_PIECE_ORDER.indexOf(first) - CAPTURED_PIECE_ORDER.indexOf(second));
    }
    return result;
  }, [baseCaptured, lineSteps, lineIndex, finished, showSolution, verdict, currentStepFen, wrong, lineStartFen]);
  const matedKing = useMemo(() => matedKingSquare(fen), [fen]);

  return { pieces, captured, squareStyles, matedKing };
}
