import type { WeaknessId } from "../../lib/diagnostic";

// Targeted sessions offered next to the normal session.
export const FOCUS_SESSIONS: { id: Extract<WeaknessId, "endgame" | "opening"> }[] = [{ id: "endgame" }, { id: "opening" }];

export type InspectorTab = "exercise" | "puzzles" | "finales" | "openings" | "traps" | "progress";
/** The trainings outside your games (problem banks, openings, traps, endgames): one tab each, after “Mon jeu” (`progress`). */
export const ATELIERS = [
  { id: "puzzles" },
  { id: "openings" },
  { id: "traps" },
  { id: "finales" },
] as const;
export type AtelierId = (typeof ATELIERS)[number]["id"];
export const isAtelier = (tab: string): tab is AtelierId => ATELIERS.some((atelier) => atelier.id === tab);
