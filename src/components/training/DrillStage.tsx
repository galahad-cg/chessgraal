import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ReviewPlayerProfile } from "../board/ReviewPlayerProfile";
import { capturedPiecesFromFen } from "../../lib/captured";
import { tr } from "../../i18n";

/** The two banner slots above and below the Training board (`top` / `bottom` of `BoardWorkspace`), provided by the Training panel. */
export const DrillPlayerSlots = createContext<{ top: HTMLElement | null; bottom: HTMLElement | null }>({ top: null, bottom: null });

/**
 * A drill's board in the shared board slot (`stage`), plus the same “White / Black” banners with the captured pieces
 * as on an exercise, Review or Position board: the pieces are deduced from the position shown. Without a board in the stage (the workshop home, before any drill), no banner either.
 */
export function DrillStage({ stage, board, fen, orientation }: { stage: HTMLElement | null; board: ReactNode; fen: string; orientation: "white" | "black" }) {
  const slots = useContext(DrillPlayerSlots);
  const captured = useMemo(() => capturedPiecesFromFen(fen), [fen]);
  const topColor = orientation === "white" ? "b" : "w";
  const bottomColor = topColor === "w" ? "b" : "w";
  const banner = (color: "w" | "b") => <ReviewPlayerProfile name={color === "w" ? tr("position.sideWhite") : tr("position.sideBlack")} color={color} captured={captured} />;
  return <>
    {stage && createPortal(board, stage)}
    {stage && slots.top && createPortal(banner(topColor), slots.top)}
    {stage && slots.bottom && createPortal(banner(bottomColor), slots.bottom)}
  </>;
}
