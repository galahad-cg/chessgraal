import { useSessionState } from "../../hooks/useSessionState";
import { ChevronDown, ChevronRight, Star } from "lucide-react";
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
      <button type="button" className="theme-group-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
        <span className="theme-group-titles">
          <strong>{varied ? L("Pièges de cette ouverture et de celles de l'adversaire", "Traps from this opening and the opponent's") : L("Pièges de cette ouverture", "Traps from this opening")}</strong>
          <span>{chosen > 0 ? L(`${traps.length} · ${chosen} en favori`, `${traps.length} · ${chosen} in favourites`) : traps.length}</span>
        </span>
      </button>
      {open && (
        <div className="theme-group-body">
          <div className="theme-group-idea-row">
            <p className="theme-group-idea">{L("Une étoile ajoute le piège à Mes favoris.", "A star adds the trap to My favourites.")}</p>
            {onToggleAll && traps.length > 1 && <button type="button" className="tertiary-button" onClick={() => onToggleAll(traps.map((trap) => trap.id), !all)}>{all ? L("Tout retirer", "Remove all") : L("Tout mettre en favori", "Star all")}<Star size={16} aria-hidden="true" /></button>}
          </div>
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
