import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight } from "lucide-react";
import FavoriteButton from "./FavoriteButton";
import { L } from "../../lib/hints/core";
import { trapText } from "../../lib/trapsEn";
import type { Trap } from "../../lib/traps";

/**
 * The traps set from an opening's lines, for either side, each with its star (a star puts it in “My favourites”).
 * Folded unless `defaultOpen`; `nested`: drawn inside the opening's own block, under its row.
 */
export default function LinkedTraps({ traps, hearted, onToggle, onToggleAll, defaultOpen = false, nested = false, memoryKey = null, varied = false }: {
  traps: readonly Trap[]; hearted: readonly string[]; onToggle: (id: string) => void; /** Stars all the listed traps (`true`) or takes all their stars away (`false`). */ onToggleAll?: (ids: string[], on: boolean) => void; defaultOpen?: boolean; nested?: boolean;
  /** Identifies this list so it stays unfolded or folded when the user leaves the screen and comes back. */
  memoryKey?: string | null;
  /** The list also holds the traps of the openings the opponent turns to when he varies his play. */
  varied?: boolean;
}) {
  const [open, setOpen] = useSessionState(memoryKey, defaultOpen);
  if (!traps.length) return null;
  const chosen = traps.filter((trap) => hearted.includes(trap.id)).length;
  const all = chosen === traps.length;
  return (
    <section className={`theme-group linked-traps${open ? " is-open" : ""}${nested ? " is-nested" : ""}`}>
      {/* The star-all sits beside the header, not in it (no button in a button), over the column of the rows' stars. */}
      <div className="theme-group-row">
        <button type="button" className="theme-group-head" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          <span className="theme-group-titles">
            <strong>{varied ? L("Pièges de l'ouverture et de ses variantes", "Traps from the opening and its variations") : L("Pièges de cette ouverture", "Traps from this opening")}</strong>
            {/* Always “starred/total”: the header keeps its height when the stars change. */}
            <span title={L(`${chosen} en favori sur ${traps.length}`, `${chosen} of ${traps.length} in favourites`)}>{chosen}/{traps.length}</span>
          </span>
        </button>
        {onToggleAll && traps.length > 1 && <FavoriteButton on={all} name={L("tous les pièges de la liste", "all the traps in the list")} onToggle={() => onToggleAll(traps.map((trap) => trap.id), !all)} />}
      </div>
      {open && (
        <div className="theme-group-body">
          <p className="theme-group-idea">{L("Une étoile ajoute le piège à Mes favoris.", "A star adds the trap to My favourites.")}</p>
          <div className="training-queue">
            {traps.map((trap) => (
              <article key={trap.id} className="training-queue-item">
                <div>
                  <strong>{trapText(trap).name}</strong>
                  <span>{trap.side === "w" ? L("Blancs", "White") : L("Noirs", "Black")}</span>
                </div>
                <div className="training-queue-actions">
                  <FavoriteButton on={hearted.includes(trap.id)} name={trapText(trap).name} onToggle={() => onToggle(trap.id)} />
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
