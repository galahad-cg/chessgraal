import FavoriteButton from "./FavoriteButton";
import { L } from "../../lib/hints/core";
import { trapText } from "../../lib/trapsEn";
import type { Trap } from "../../lib/traps";

/** The traps set from an opening's lines, for either side, each with its heart: a heart puts it in “My training”. */
export default function LinkedTraps({ traps, hearted, onToggle }: { traps: readonly Trap[]; hearted: readonly string[]; onToggle: (id: string) => void }) {
  if (!traps.length) return null;
  return (
    <div className="training-queue linked-traps">
      <p className="training-footnote">{L("Pièges de cette ouverture : un cœur les ajoute à Mon entraînement.", "Traps from this opening: a heart adds them to My training.")}</p>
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
  );
}
