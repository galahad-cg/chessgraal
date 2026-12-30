import { BookOpen, CalendarDays, CircleCheck, Crown, Flame, Puzzle as PuzzleIcon, Star, Timer } from "lucide-react";
import type { ReviewMove } from "../../lib/types";
import { L } from "../../lib/hints/core";
import { DRILL_ROUNDS, favoritesToReview } from "../../lib/drill";
import { ENDGAME_SESSION_SIZE, loadEndgameState, type EndgameDrill } from "../../lib/endgames";
import { loadOpeningStudy } from "../../lib/openingBook";
import { openingName } from "../../lib/openings";
import type { DailyStatus } from "../../lib/puzzleModes";
import { PUZZLE_SESSION_SIZE } from "../../lib/puzzles";
import { loadTrapProgress, TRAPS } from "../../lib/traps";
import { trapText } from "../../lib/trapsEn";
import { loadFavorites } from "../../lib/favorites";
import { endgameCandidates, openingCandidates, trapCandidates, workshopOfDay, type DayKind } from "../../lib/workshopOfDay";
import type { AtelierId } from "./trainingTabs";
import type { useDailyPuzzle } from "./useDailyPuzzle";

/** Launch buttons of the workshops: in the hub of a large screen, in each workshop's panel on a phone, and in the first steps. */

/** Class of a shortcut: the main button of the screen it sits on is `primary`, the others stay secondary. */
const shortcutClass = (primary?: boolean) => (primary ? "primary-button" : "secondary-button");

const WORKSHOPS: Record<AtelierId, { icon: typeof Crown; label: () => string; count: number; title: () => string }> = {
  puzzles: { icon: PuzzleIcon, label: () => L("Problèmes", "Puzzles"), count: PUZZLE_SESSION_SIZE, title: () => L("Séance mixte de problèmes tactiques", "Mixed session of tactical puzzles") },
  openings: {
    icon: BookOpen, label: () => L("Ouvertures", "Openings"), count: DRILL_ROUNDS,
    title: () => loadFavorites().openings.length > 0
      ? L("Série mixte de tes ouvertures favorites", "Mixed series of your favourite openings")
      : L("Série mixte des principales ouvertures, avec les Blancs et les Noirs", "Mixed series of the main openings, as White and Black"),
  },
  traps: { icon: Flame, label: () => L("Pièges", "Traps"), count: DRILL_ROUNDS, title: () => L("Série mixte de pièges d’ouverture, à déjouer ou à tendre", "Mixed series of opening traps, to avoid or to set") },
  finales: { icon: Crown, label: () => L("Finales", "Endgames"), count: ENDGAME_SESSION_SIZE, title: () => L("Séance mixte de finales fondamentales", "Mixed session of fundamental endgames") },
};

/** Random session of a workshop: same name and same icon wherever it is launched from. */
export function WorkshopButton({ workshop, onStart, primary, disabled }: { workshop: AtelierId; onStart: () => void; primary?: boolean; disabled?: boolean }) {
  const { icon: Icon, label, count, title } = WORKSHOPS[workshop];
  return <button type="button" className={shortcutClass(primary)} title={title()} disabled={disabled} onClick={onStart}><Icon size={16} aria-hidden="true" />{label()} · {count}</button>;
}

/** Exercise of the day, whatever the workshop: ticked once it is solved, its name and its state in the tooltip. */
function DayButton({ label, detail, solved, disabled, onStart }: { label: string; detail: string; solved: boolean; disabled: boolean; onStart: () => void }) {
  const Icon = solved ? CircleCheck : CalendarDays;
  return <button type="button" className="secondary-button" title={`${label} · ${detail}`} disabled={disabled} onClick={onStart}><Icon size={16} aria-hidden="true" />{label}</button>;
}

/** Problem of the day. */
export function DailyPuzzleButton({ daily, busy, onLaunch }: { daily: ReturnType<typeof useDailyPuzzle>; busy: boolean; onLaunch: (move: ReviewMove) => void }) {
  const detail = (daily.status === "solved" ? L("réussi aujourd’hui", "solved today") : daily.status === "failed" ? L("raté aujourd’hui, il reviendra en révision", "missed today, it will come back for review") : daily.rating ? L(`niveau ${daily.rating}`, `level ${daily.rating}`) : "…")
    + (daily.streak > 0 ? ` · ${L(`série de ${daily.streak} jour${daily.streak > 1 ? "s" : ""}`, `${daily.streak}-day streak`)}` : "");
  return <DayButton label={L("Problème du jour", "Daily puzzle")} detail={detail} solved={daily.status === "solved"} disabled={!daily.move || busy} onStart={() => daily.move && onLaunch(daily.move)} />;
}

export const dayLabel = (kind: DayKind) => kind === "opening" ? L("Ouverture du jour", "Opening of the day") : kind === "trap" ? L("Piège du jour", "Trap of the day") : L("Finale du jour", "Endgame of the day");
const dayState = (kind: DayKind, status: DailyStatus) => status === "todo" ? ""
  : ` · ${status === "failed" ? L("à revoir", "to review") : kind === "trap" ? L("réussi aujourd’hui", "done today") : L("réussie aujourd’hui", "done today")}`;

/** Opening, trap or endgame of the day; `drills`: the endgame bank, null while it loads. */
export function WorkshopDayButton({ kind, drills = null, busy, onStart }: { kind: DayKind; drills?: EndgameDrill[] | null; busy: boolean; onStart: (id: string) => void }) {
  // Read at every render: the screen renders again at the end of a session or a run, and that is when the result changes.
  const pick = workshopOfDay(kind, kind === "opening" ? openingCandidates(loadOpeningStudy()) : kind === "trap" ? trapCandidates(loadTrapProgress()) : endgameCandidates(drills ?? [], loadEndgameState()));
  const trap = kind === "trap" ? TRAPS.find(({ id }) => id === pick?.id) : undefined;
  const name = !pick ? "…" : kind === "opening" ? openingName(pick.id) : trap ? trapText(trap).name : drills?.find(({ id }) => id === pick.id)?.title ?? "…";
  return <DayButton label={dayLabel(kind)} detail={name + (pick ? dayState(kind, pick.status) : "")} solved={pick?.status === "solved"} disabled={!pick || busy} onStart={() => pick && onStart(pick.id)} />;
}

/** Time trial (puzzle rush). */
export function PuzzleRushButton({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  return <button type="button" className="secondary-button" title={L("Contre la montre : 3 minutes, difficulté croissante, 3 erreurs permises", "Puzzle rush: 3 minutes, rising difficulty, 3 mistakes allowed")} aria-label={L("Contre la montre", "Puzzle rush")} disabled={busy}
    onClick={onStart}>
    <Timer size={16} aria-hidden="true" />{L("Contre la montre", "Puzzle rush")}
  </button>;
}

/** “My favourites”: a series on the favourite openings and traps, offered only when there are favourites. */
export function FavoritesButton({ onStart }: { onStart: () => void }) {
  const favorites = loadFavorites();
  if (favorites.openings.length + favorites.traps.length === 0) return null;
  const due = favoritesToReview(favorites, loadOpeningStudy(), loadTrapProgress(), Date.now());
  const title = L(`Série de ${DRILL_ROUNDS} manches sur tes ouvertures et pièges favoris · ${due ? `${due} à revoir` : "tout est appris"}`, `Series of ${DRILL_ROUNDS} rounds on your favourite openings and traps · ${due ? `${due} to review` : "all learned"}`);
  return <button type="button" className="secondary-button" title={title} aria-label={L("Mes favoris", "My favourites")}
    onClick={onStart}><Star size={16} aria-hidden="true" />{L("Mes favoris", "My favourites")}{due > 0 && ` · ${due}`}</button>;
}
