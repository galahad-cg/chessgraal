import { mateLengthAfterMove } from "./engineScore";
import type { EngineEval } from "./types";

/** Maximum loss (centipawns) against the reference for another move to remain accepted. */
export const ACCEPTABLE_LOSS_CP = 50;

/**
 * Compares the move tried with the Stockfish reference recomputed during the exercise.
 *
 * The reference move saved in the game analysis (`storedBestUci`, the one the hints recommend)
 * is always accepted: the exercise's re-evaluation is done at a lower depth and may rank
 * another move first, or dismiss the recommended move by a few centipawns, especially in positions already very
 * unbalanced. Refusing the move the application itself recommends would be inconsistent.
 */
export function compareCandidate(
  reference: EngineEval,
  candidate: EngineEval,
  playedUci: string,
  storedBestUci?: string | null,
) {
  const bestUci = reference.pv[0];
  const isBest = Boolean((bestUci && bestUci === playedUci) || (storedBestUci && storedBestUci === playedUci));

  // Do not apply a centipawn threshold when a mate is involved.
  const mateInvolved = reference.mate !== null || candidate.mate !== null;

  // Stockfish expresses the score from the point of view of the side to move.
  // After the candidate move, the side to move changes: the sign is therefore inverted.
  const candidateForMover = -candidate.scoreCp;

  const lossCp = Math.max(0, reference.scoreCp - candidateForMover);

  // After the candidate move, the mate score is that of the opponent on the move:
  // mate 0 = immediate mate; mate -k = the opponent is mated in k of their moves.
  // Length of the mate for the player, candidate move included.
  const candidateMateLength = mateLengthAfterMove(candidate);

  // Another mate is accepted only if it is as short as the reference or shorter.
  const keepsForcedMate =
    reference.mate !== null &&
    reference.mate > 0 &&
    candidateMateLength !== null &&
    candidateMateLength <= reference.mate;

  return {
    isBest,
    mateInvolved,
    keepsForcedMate,
    candidateForMover,
    lossCp,
    acceptable: isBest || keepsForcedMate || (!mateInvolved && lossCp <= ACCEPTABLE_LOSS_CP),
  };
}
