import { X } from "lucide-react";
import { L } from "../../lib/hints/core";
import { ENDGAME_FAMILIES, ENDGAME_GOAL_LABELS } from "../../lib/endgames";
import type { ReviewMove } from "../../lib/types";

/** Top of the exercise panel: the level eyebrow with “Fermer” outside a session, or the identity of a problem or endgame session. */
export default function ExerciseHeading({ move, difficulty, inMateSequence, autoAdvance, done, onClose }: {
  move: ReviewMove;
  difficulty: number;
  inMateSequence: boolean;
  autoAdvance: boolean;
  /** Finished or solved: the session identity drops “À toi de jouer”. */
  done: boolean;
  onClose: () => void;
}) {
  return (
    <>
      {(inMateSequence || !autoAdvance) && (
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
      {/* Problem and endgame sessions: same anatomy as the opening and trap panels (Galahad, then name, then state, then the actions). The title never gives away the motif or the idea. */}
      {autoAdvance && !inMateSequence && (move.puzzle || move.endgame) && (
        <div className="theme-exercises session-identity">
          {/* Empty slot of the move strip (openings and traps have one): the name and the buttons then sit at the same height in the four workshops. */}
          <div className="trap-practice-bar" aria-hidden="true" />
          <div className="training-card-heading trap-heading">
            <div>
              <h3>{move.puzzle ? L("Problème tactique", "Tactical puzzle") : (ENDGAME_FAMILIES.find((family) => family.id === move.endgame!.family)?.label ?? L("Finale", "Endgame"))}</h3>
              <p>{move.puzzle ? `${move.puzzle.rating} · ` : `${L("objectif : ", "goal: ")}${move.endgame!.goal === "win" ? L("gagner", "win") : L("annuler", "draw")} · `}{L("tu joues les ", "you play ")}{move.color === "w" ? L("Blancs", "White") : L("Noirs", "Black")}</p>
            </div>
          </div>
          {!done && <p className="calc-hint">{L("À toi de jouer", "Your move")}</p>}
        </div>
      )}
    </>
  );
}
