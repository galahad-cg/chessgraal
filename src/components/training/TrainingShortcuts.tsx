import { Flame, Puzzle as PuzzleIcon, Star } from "lucide-react";
import { L } from "../../lib/hints/core";
import { DRILL_ROUNDS, favoritesToReview } from "../../lib/drill";
import { loadOpeningStudy } from "../../lib/openingBook";
import { PUZZLE_SESSION_SIZE } from "../../lib/puzzles";
import { loadTrapProgress } from "../../lib/traps";
import { loadFavorites } from "../../lib/favorites";

/** Launch buttons of the first steps, when there is no game yet. The workshops themselves open on cards (`TrainingCards`). */

const WORKSHOPS = {
  puzzles: { icon: PuzzleIcon, label: () => L("Problèmes", "Puzzles"), count: PUZZLE_SESSION_SIZE, title: () => L("Séance mixte de problèmes tactiques", "Mixed session of tactical puzzles") },
  traps: { icon: Flame, label: () => L("Pièges", "Traps"), count: DRILL_ROUNDS, title: () => L("Série mixte de pièges d’ouverture, à déjouer ou à tendre", "Mixed series of opening traps, to avoid or to set") },
};

export function WorkshopButton({ workshop, onStart }: { workshop: keyof typeof WORKSHOPS; onStart: () => void }) {
  const { icon: Icon, label, count, title } = WORKSHOPS[workshop];
  return <button type="button" className="secondary-button" title={title()} onClick={onStart}><Icon size={16} aria-hidden="true" />{label()} · {count}</button>;
}

/** “My favourites”: a series on the favourite openings and traps, offered only when there are favourites. */
export function FavoritesButton({ onStart }: { onStart: () => void }) {
  const favorites = loadFavorites();
  if (favorites.openings.length + favorites.traps.length === 0) return null;
  const due = favoritesToReview(favorites, loadOpeningStudy(), loadTrapProgress(), Date.now());
  const title = L(`Série de ${DRILL_ROUNDS} exercices sur tes ouvertures et pièges favoris · ${due ? `${due} à revoir` : "tout est appris"}`, `Series of ${DRILL_ROUNDS} exercises on your favourite openings and traps · ${due ? `${due} to review` : "all learned"}`);
  return <button type="button" className="secondary-button" title={title} aria-label={L("Mes favoris", "My favourites")}
    onClick={onStart}><Star size={16} aria-hidden="true" />{L("Mes favoris", "My favourites")}{due > 0 && ` · ${due}`}</button>;
}
