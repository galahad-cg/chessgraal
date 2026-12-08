import { useEffect, useRef } from "react";
import type { PieceRenderObject } from "react-chessboard";
import { L } from "../../lib/hints/core";
import { promotionPlacement, type PromotionPiece } from "../../lib/promotion";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import "./PromotionPicker.css";

const CHOICES: Array<{ type: PromotionPiece; label: string }> = [
  { type: "q", label: "dame" },
  { type: "r", label: "tour" },
  { type: "b", label: "fou" },
  { type: "n", label: "cavalier" },
];

/**
 * Promotion picker shown on the board, at the pawn's arrival square: queen, rook, bishop or knight, with the
 * board's piece style. Placed in a `position: relative` container the size of the board.
 * A click outside the picker or the Escape key cancels the promotion.
 */
export default function PromotionPicker({
  square,
  color,
  orientation,
  pieces,
  onSelect,
  onCancel,
}: {
  square: string;
  color: "w" | "b";
  orientation: "white" | "black";
  pieces: PieceRenderObject;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const { column, fromBottom } = promotionPlacement(square, orientation);
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  useBackToClose(onCancel);

  return (
    <div className="promotion-layer" role="presentation" onClick={onCancel}>
      <div
        ref={dialog}
        className={`promotion-picker${fromBottom ? " from-bottom" : ""}`}
        style={{ left: `${column * 12.5}%`, top: fromBottom ? "50%" : "0%" }}
        role="dialog"
        aria-label={L("Choisir la pièce de promotion", "Choose the promotion piece")}
        onClick={(event) => event.stopPropagation()}
      >
        {CHOICES.map(({ type, label }) => {
          const render = pieces[`${color}${type.toUpperCase()}`];
          return (
            <button
              key={type}
              type="button"
              className="promotion-choice"
              aria-label={`Promouvoir en ${label}`}
              title={label.charAt(0).toUpperCase() + label.slice(1)}
              onClick={() => onSelect(type)}
            >
              {render ? render({ svgStyle: { width: "100%", height: "100%" } }) : label.charAt(0).toUpperCase()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
