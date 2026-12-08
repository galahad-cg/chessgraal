import { Heart } from "lucide-react";
import { L } from "../../lib/hints/core";

/** The heart of an opening or a trap, the same in every list. `name`: what it marks, for screen readers. */
export default function FavoriteButton({ on, name, onToggle }: { on: boolean; name: string; onToggle: () => void }) {
  const title = on ? L("Retirer de mes favoris", "Remove from my favourites") : L("Ajouter à mes favoris", "Add to my favourites");
  return (
    <button type="button" className="secondary-button favorite-button" aria-pressed={on} aria-label={`${title} : ${name}`} title={title} onClick={onToggle}>
      <Heart size={16} aria-hidden="true" />
    </button>
  );
}
