import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { Compass } from "lucide-react";
import { L } from "../../lib/hints/core";
import { BackTitleSlot } from "./SessionHeading";

/** Opens a position in the Position tab; provided by the Training screen. */
export const OpenPositionContext = createContext<((fen: string, flipped: boolean, past: string[]) => void) | null>(null);

/**
 * Free exploration of the position on the board, the same button on every training screen: at the end of the heading line
 * on a computer, at the right end of the back band on a phone. The Training screen stays mounted, so the session is found again on return.
 */
export function ExploreButton({ fen, orientation, past = [] }: { fen: string; orientation: "white" | "black"; /** Positions that led to `fen`, to step back through in Position. */ past?: string[] }) {
  const open = useContext(OpenPositionContext);
  const slot = useContext(BackTitleSlot);
  if (!open) return null;
  const button = (
    <button type="button" className="back-bar-button heading-action" aria-label={L("Explorer", "Explore")} title={L("Explorer : ouvrir cette position dans l’onglet Position (autres coups, lignes de Stockfish)", "Explore: open this position in the Position tab (other moves, Stockfish lines)")} onClick={() => open(fen, orientation === "black", past)}><Compass size={18} aria-hidden="true" /></button>
  );
  return slot ? createPortal(button, slot) : button;
}
