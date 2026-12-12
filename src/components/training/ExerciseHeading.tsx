import { X } from "lucide-react";
import { L } from "../../lib/hints/core";
import { ENDGAME_GOAL_LABELS } from "../../lib/endgames";
import type { ReviewMove } from "../../lib/types";
import { SessionHeading } from "./SessionHeading";

/** Top of the exercise panel: the level eyebrow with “Fermer” outside a session, or the identity of the running session. */
export default function ExerciseHeading({ move, difficulty, inMateSequence, autoAdvance, heading, done, onClose }: {
  move: ReviewMove;
  difficulty: number;
  inMateSequence: boolean;
  autoAdvance: boolean;
  heading?: { title: string; subtitle?: string };
  /** Finished or solved: the session identity drops “À toi de jouer”. */
  done: boolean;
  onClose: () => void;
}) {
  return (
    <>
      {!heading && (inMateSequence || !autoAdvance) && (
        <div className="live-inspector-heading">
          <div>
            <span className="review-eyebrow">{move.repertoire ? L("RÉPERTOIRE", "REPERTOIRE") : inMateSequence ? (move.puzzle ? L("PROBLÈME", "PUZZLE") : L("MAT FORCÉ", "FORCED MATE")) : move.puzzle ? `${L("PROBLÈME", "PUZZLE")} ${move.puzzle.rating}` : move.endgame ? `${L("FINALE", "ENDGAME")} · ${ENDGAME_GOAL_LABELS[move.endgame.goal].toUpperCase()}` : `${L("NIVEAU", "LEVEL")} ${difficulty}`}</span>
            {inMateSequence && <h3>{move.puzzle || move.repertoire ? L("Trouve la suite", "Find the follow-up") : L("Séquence de mat forcé", "Forced mate sequence")}</h3>}
          </div>
          {!autoAdvance && (
            <button type="button" className="tertiary-button" onClick={onClose}><X size={16} aria-hidden="true" />{L("Fermer", "Close")}</button>
          )}
        </div>
      )}
      {/* Every session: same anatomy as the opening and trap panels (Galahad, then name, then state, then the actions). The title never gives away the motif or the idea. */}
      {heading && (
        <div className="theme-exercises session-identity">
          {/* Empty slot of the move strip (openings and traps have one): the name and the buttons then sit at the same height in every session. */}
          <div className="trap-practice-bar" aria-hidden="true" />
          <SessionHeading title={heading.title} subtitle={heading.subtitle} />
          {!done && <p className="calc-hint">{!inMateSequence ? L("À toi de jouer", "Your move") : move.puzzle || move.repertoire ? L("Trouve la suite", "Find the follow-up") : L("Séquence de mat forcé", "Forced mate sequence")}</p>}
        </div>
      )}
    </>
  );
}
