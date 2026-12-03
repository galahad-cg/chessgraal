import type { CSSProperties } from "react";
import { SparePiece } from "react-chessboard";
import { L } from "../lib/hints/core";
import { PALETTE, ringLayout, ringOffset } from "./positionEditorData";

/** Ring of the 12 pieces around a point (fixed on screen), brought back into the window: each piece slides onto the board. */
export default function PieceRing({ center, size, tool, onPick }: { center: { x: number; y: number }; size: number; tool: string | null; onPick: (key: string) => void }) {
  const { piece, radius, x, y } = ringLayout(center, size);
  return (
    <div className="position-ring" role="group" aria-label={L("Pièces à glisser sur le plateau", "Pieces to drag onto the board")}
 style={{ left: x, top: y, "--ring-piece": `${piece}px` } as CSSProperties}>
      {PALETTE.map((item) => {
        return (
          <button key={item.key} type="button" className="position-tool position-ring-piece" aria-pressed={tool === item.key} aria-label={item.label} title={item.label} style={ringOffset(item.key, radius)} onClick={() => onPick(item.key)}>
            <SparePiece pieceType={item.key} />
          </button>
        );
      })}
    </div>
  );
}
