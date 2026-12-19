import { X } from "lucide-react";
import { L } from "../../lib/hints/core";
import { ENDGAME_GOAL_LABELS } from "../../lib/endgames";
import type { ReviewMove } from "../../lib/types";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";

/** Top of the exercise panel: the level eyebrow with “Fermer” outside a session, or the identity of the running session. */
export default function ExerciseHeading({ move, difficulty, inMateSequence, autoAdvance, heading, onClose, fen, orientation, past }: {
  move: ReviewMove;
  difficulty: number;
  inMateSequence: boolean;
  autoAdvance: boolean;
  heading?: { title: string; subtitle?: string };
  onClose: () => void;
  /** Position on the board and side at the bottom, for the exploration button. */
  fen: string;
  orientation: "white" | "black";
  past: string[];
}) {
  return (
    <>
      {!heading && (inMateSequence || !autoAdvance) && (
        <div className="live-inspector-heading">
          <div>
            <span className="review-eyebrow">{move.repertoire ? L("RÉPERTOIRE", "REPERTOIRE") : move.endgame ? `${L("FINALE", "ENDGAME")} · ${ENDGAME_GOAL_LABELS[move.endgame.goal].toUpperCase()}` : inMateSequence ? (move.puzzle ? L("PROBLÈME", "PUZZLE") : L("MAT FORCÉ", "FORCED MATE")) : move.puzzle ? `${L("PROBLÈME", "PUZZLE")} ${move.puzzle.rating}` : `${L("NIVEAU", "LEVEL")} ${difficulty}`}</span>
            {inMateSequence && <h3>{move.endgame ? (move.endgame.goal === "win" ? L("Jusqu’au mat", "Until mate") : L("Tiens la nulle", "Hold the draw")) : move.puzzle || move.repertoire ? L("Trouve la suite", "Find the follow-up") : L("Séquence de mat forcé", "Forced mate sequence")}</h3>}
          </div>
          {!autoAdvance && (
            <button type="button" className="tertiary-button" onClick={onClose}><X size={16} aria-hidden="true" />{L("Fermer", "Close")}</button>
          )}
          {/* Last, so it keeps the right edge as under every other heading. */}
          <ExploreButton fen={fen} orientation={orientation} past={past} />
        </div>
      )}
      {/* Every session: same anatomy as the opening and trap panels (Galahad, then name, then the actions). The title never gives away the motif or the idea. */}
      {heading && (
        <div className="theme-exercises session-identity">
          {/* Empty slot of the move strip (openings and traps have one): the name and the buttons then sit at the same height in every session. */}
          <div className="trap-practice-bar" aria-hidden="true" />
          <SessionHeading title={heading.title} subtitle={heading.subtitle} action={<ExploreButton fen={fen} orientation={orientation} past={past} />} />
        </div>
      )}
    </>
  );
}
