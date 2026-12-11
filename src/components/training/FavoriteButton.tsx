import { useState } from "react";
import { Heart } from "lucide-react";
import { L } from "../../lib/hints/core";

/** The heart of an opening or a trap, the same in every list. `name`: what it marks, for screen readers. */
export default function FavoriteButton({ on, name, onToggle }: { on: boolean; name: string; onToggle: () => void }) {
  // A short pop when the heart is given, so the row that stays in place shows that the tap counted.
  const [pop, setPop] = useState(false);
  const title = on ? L("Retirer de mes favoris", "Remove from my favourites") : L("Ajouter à mes favoris", "Add to my favourites");
  return (
    <button type="button" className={`tertiary-button favorite-button${pop ? " is-popping" : ""}`} aria-pressed={on} aria-label={`${title} : ${name}`} title={title} onClick={() => { if (!on) setPop(true); onToggle(); }} onAnimationEnd={() => setPop(false)}>
      <Heart size={16} aria-hidden="true" />
    </button>
  );
}
