import { BookOpen, CalendarDays, CircleCheck, Flame, Star, Timer } from "lucide-react";
import type { ReviewMove } from "../../lib/types";
import { L } from "../../lib/hints/core";
import { DRILL_ROUNDS, favoritesToReview } from "../../lib/drill";
import { loadOpeningStudy } from "../../lib/openingBook";
import { loadTrapProgress } from "../../lib/traps";
import { loadFavorites } from "../../lib/favorites";
import type { useDailyPuzzle } from "./useDailyPuzzle";

/** Shortcut buttons of the training homes: in the “Ateliers” hub, and on a phone in the Problems panel or the first steps. */

/** Class of a shortcut: the main button of the screen it sits on is `primary`, the others stay secondary. */
const shortcutClass = (primary?: boolean) => (primary ? "primary-button" : "secondary-button");

/** Problem of the day. */
export function DailyPuzzleButton({ daily, busy, onLaunch, primary }: { daily: ReturnType<typeof useDailyPuzzle>; busy: boolean; onLaunch: (move: ReviewMove) => void; primary?: boolean }) {
  const title = L("Problème du jour", "Daily puzzle") + " · " + (daily.status === "solved" ? L("réussi aujourd’hui", "solved today") : daily.status === "failed" ? L("raté aujourd’hui, il reviendra en révision", "missed today, it will come back for review") : daily.rating ? L(`difficulté ${daily.rating}`, `difficulty ${daily.rating}`) : "…")
    + (daily.streak > 0 ? ` · ${L(`série de ${daily.streak} jour${daily.streak > 1 ? "s" : ""}`, `${daily.streak}-day streak`)}` : "");
  return <button type="button" className={shortcutClass(primary)} title={title} aria-label={L("Problème du jour", "Daily puzzle")} disabled={!daily.move || busy}
    onClick={() => daily.move && onLaunch(daily.move)}>
    {daily.status === "solved" ? <CircleCheck size={16} aria-hidden="true" /> : <CalendarDays size={16} aria-hidden="true" />}{L("Problème du jour", "Daily puzzle")}
  </button>;
}

/** Time trial (puzzle rush). */
export function PuzzleRushButton({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  return <button type="button" className="secondary-button" title={L("Contre la montre : 3 minutes, difficulté croissante, 3 erreurs permises", "Puzzle rush: 3 minutes, rising difficulty, 3 mistakes allowed")} aria-label={L("Contre la montre", "Puzzle rush")} disabled={busy}
    onClick={onStart}>
    <Timer size={16} aria-hidden="true" />{L("Contre la montre", "Puzzle rush")}
  </button>;
}

/** “My favourites”: a series on the favourite openings and traps, offered only when there are favourites. */
export function FavoritesButton({ onStart, primary }: { onStart: () => void; primary?: boolean }) {
  const favorites = loadFavorites();
  if (favorites.openings.length + favorites.traps.length === 0) return null;
  const due = favoritesToReview(favorites, loadOpeningStudy(), loadTrapProgress(), Date.now());
  const title = L(`Série de ${DRILL_ROUNDS} manches sur tes ouvertures et pièges favoris · ${due ? `${due} à revoir` : "tout est appris"}`, `Series of ${DRILL_ROUNDS} rounds on your favourite openings and traps · ${due ? `${due} to review` : "all learned"}`);
  return <button type="button" className={shortcutClass(primary)} title={title} aria-label={L("Mes favoris", "My favourites")}
    onClick={onStart}><Star size={16} aria-hidden="true" />{L("Mes favoris", "My favourites")}{due > 0 && ` · ${due}`}</button>;
}

/** Series on the favourite openings only, offered only when there are some. */
export function OpeningsButton({ onStart, primary }: { onStart: () => void; primary?: boolean }) {
  if (loadFavorites().openings.length === 0) return null;
  return <button type="button" className={shortcutClass(primary)} title={L(`Série de ${DRILL_ROUNDS} manches sur tes ouvertures favorites`, `Series of ${DRILL_ROUNDS} rounds on your favourite openings`)} aria-label={L("Ouvertures favorites", "Favourite openings")}
    onClick={onStart}><BookOpen size={16} aria-hidden="true" />{L("Ouvertures", "Openings")} · {DRILL_ROUNDS}</button>;
}

/** Mixed series of opening traps. */
export function TrapsButton({ onStart, primary }: { onStart: () => void; primary?: boolean }) {
  return <button type="button" className={shortcutClass(primary)} title={L("Série mixte de pièges d’ouverture, à déjouer ou à tendre", "Mixed series of opening traps, to avoid or to set")} aria-label={L("Pièges d’ouverture", "Opening traps")}
    onClick={onStart}><Flame size={16} aria-hidden="true" />{L("Pièges", "Traps")} · {DRILL_ROUNDS}</button>;
}
