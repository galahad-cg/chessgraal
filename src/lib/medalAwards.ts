/**
 * Medals reached but not presented yet. A medal is saved the moment it is earned, yet it stays out of sight until its session
 * is finished or abandoned: every screen shows the one presented last, and the award window then turns it into the new one.
 */
import { heldMasteryMedals, type MasteryKind } from "./mastery";
import { loadPuzzleState } from "./puzzles";
import { readStoredJson } from "./storageSafety";
import type { TacticThemeId } from "./tacticThemes";
import { isBetterMedal, MEDALS, type MedalId } from "./themeRatings";

export type AwardId = TacticThemeId | MasteryKind;
export type MedalAward = { id: AwardId; from: MedalId | null; to: MedalId };
type Medals = Partial<Record<AwardId, MedalId>>;

export const MEDALS_SHOWN_KEY = "chessgraal-medals-shown-v1";

const listeners = new Set<() => void>();
let revision = 0;
export function subscribeMedals(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const medalsRevision = (): number => revision;
/** Tells the screens that a medal was reached or presented. */
export function announceMedals() {
  revision += 1;
  listeners.forEach((listener) => listener());
}

function heldMedals(): Medals {
  const themes = Object.entries(loadPuzzleState().themes).flatMap(([id, rated]) => (rated?.medal ? [[id, rated.medal]] : []));
  return { ...Object.fromEntries(themes), ...heldMasteryMedals() };
}

/** Null before the first visit: nothing is waiting then. */
function shownMedals(): Medals | null {
  const raw = readStoredJson(MEDALS_SHOWN_KEY, null) as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return Object.fromEntries(Object.entries(raw).filter(([, medal]) => MEDALS.some(({ id }) => id === medal))) as Medals;
}

function save(shown: Medals) {
  try { localStorage.setItem(MEDALS_SHOWN_KEY, JSON.stringify(shown)); } catch { /* Presented again another time. */ }
}

/** The medals earned before this window existed are taken as presented. */
export function seedShownMedals() {
  if (!shownMedals()) save(heldMedals());
}

/** What waits to be presented, in the order of the themes. */
export function pendingMedals(): MedalAward[] {
  const shown = shownMedals();
  if (!shown) return [];
  return (Object.entries(heldMedals()) as [AwardId, MedalId][])
    .filter(([id, to]) => isBetterMedal(to, shown[id] ?? null))
    .map(([id, to]) => ({ id, from: shown[id] ?? null, to }));
}

/** Gives, for a theme or a workshop, the medal to show for the one held. */
export function medalShower(): (id: AwardId, held: MedalId | null) => MedalId | null {
  const shown = shownMedals();
  return (id, held) => (shown && held && isBetterMedal(held, shown[id] ?? null) ? shown[id] ?? null : held);
}

export function markMedalsShown(awards: readonly MedalAward[]) {
  save({ ...shownMedals(), ...Object.fromEntries(awards.map(({ id, to }) => [id, to])) });
  announceMedals();
}
