import { useState } from "react";
import { Flame, Star } from "lucide-react";
import { L } from "../../lib/hints/core";

/** The favourite mark of an opening (a star) or of a trap (the flame of the traps), the same in every list. `name`: what it marks, for screen readers. */
export default function FavoriteButton({ on, name, onToggle, trap = false }: { on: boolean; name: string; onToggle: () => void; /** A trap's mark: the flame, to tell it from an opening's star. */ trap?: boolean }) {
  // A short pop when the star is given, so the row that stays in place shows that the tap counted.
  const [pop, setPop] = useState(false);
  const title = on ? L("Retirer de mes favoris", "Remove from my favourites") : L("Ajouter à mes favoris", "Add to my favourites");
  return (
    <button type="button" className={`tertiary-button favorite-button${pop ? " is-popping" : ""}`} aria-pressed={on} aria-label={`${title} : ${name}`} title={title} onClick={() => { if (!on) setPop(true); onToggle(); }} onAnimationEnd={() => setPop(false)}>
      {trap ? <Flame size={16} aria-hidden="true" /> : <Star size={16} aria-hidden="true" />}
    </button>
  );
}
