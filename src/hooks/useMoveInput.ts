import { useCallback, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import type { PromotionPiece } from "../lib/promotion";

export type PendingPromotion = { from: string; to: string; color: "w" | "b" };

type Options = {
  /** Position being played (null: board with no playable position). */
  fen: string | null;
  /** Input allowed; otherwise no piece is selected and no move is passed on. */
  enabled: boolean;
  /** Legal move entered (with the piece chosen for a promotion); returns false if the caller refuses it. */
  onMove: (from: string, to: string, promotion?: PromotionPiece) => boolean;
};

/**
 * Move input shared by all boards (Review, Position, exercises): selecting a piece of the side to move
 * by click or input, dots for legal moves, move by click or drag, choice of the promotion piece.
 * The selection and the pending promotion are dropped as soon as the position changes or the input is blocked.
 */
export function useMoveInput({ fen, enabled, onMove }: Options) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const position = enabled ? fen : null;
  const [inputPosition, setInputPosition] = useState(position);
  if (inputPosition !== position) {
    setInputPosition(position);
    setSelectedSquare(null);
    setPendingPromotion(null);
  }

  const { legalTargets, captureTargets } = useMemo(() => {
    if (!position || !selectedSquare) return { legalTargets: [], captureTargets: [] };
    try {
      const moves = new Chess(position).moves({ square: selectedSquare as Square, verbose: true });
      return { legalTargets: moves.map((move) => move.to as string), captureTargets: moves.filter((move) => move.captured).map((move) => move.to as string) };
    } catch {
      return { legalTargets: [], captureTargets: [] };
    }
  }, [position, selectedSquare]);

  const clearSelection = useCallback(() => setSelectedSquare(null), []);
  // Stable: PromotionPicker resubscribes to the keyboard at each new onCancel function.
  const cancelPromotion = useCallback(() => setPendingPromotion(null), []);

  /** Selects a piece of the side to move (its legal destinations are displayed); any other square deselects. */
  function showLegalMoves(square: string) {
    if (!position) return;
    try {
      const chess = new Chess(position);
      setSelectedSquare(chess.get(square as Square)?.color === chess.turn() ? square : null);
    } catch {
      setSelectedSquare(null);
    }
  }

  /** Dragged or clicked move: passed on if legal; a promotion first opens the piece choice (the move is not played). */
  function handleDrop(from: string, to: string): boolean {
    if (!position) return false;
    setSelectedSquare(null);
    let move;
    try {
      move = new Chess(position).move({ from, to, promotion: "q" });
    } catch {
      return false;
    }
    if (move.promotion) {
      setPendingPromotion({ from, to, color: move.color });
      return false;
    }
    return onMove(from, to);
  }

  /** Left click: plays to a legal destination of the selected piece, otherwise (de)selects. */
  function handleSquareClick(square: string) {
    if (selectedSquare && legalTargets.includes(square)) handleDrop(selectedSquare, square);
    else showLegalMoves(square);
  }

  function choosePromotion(piece: PromotionPiece) {
    if (!pendingPromotion) return;
    setPendingPromotion(null);
    onMove(pendingPromotion.from, pendingPromotion.to, piece);
  }

  return {
    selectedSquare,
    legalTargets,
    captureTargets,
    pendingPromotion,
    showLegalMoves,
    clearSelection,
    handleSquareClick,
    handleDrop,
    choosePromotion,
    cancelPromotion,
  };
}
