import type { CapturedPieceType } from "../../lib/captured";
import type { LineStep, ThreatMark, captureBalance } from "../../lib/hints";

/** Wrong move shown on the board until « Réessayer »; refutationUci = best opponent reply (red arrow). */
export type WrongAttempt = {
  refutationUci: string | null;
  offLine?: boolean;
  lostMaterial?: boolean;
  mateAgainst?: boolean;
  marks?: ThreatMark[];
  balance?: ReturnType<typeof captureBalance>;
  refutation?: { fen: string; steps: LineStep[]; mate?: boolean };
};

/** Move tried by the player (for the last-move outline and the possible capture). */
export type Tentative = { uci: string; capture: CapturedPieceType | null };
