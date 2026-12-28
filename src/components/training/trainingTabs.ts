import type { WeaknessId } from "../../lib/diagnostic";

// Targeted sessions offered next to the normal session.
export const FOCUS_SESSIONS: { id: Extract<WeaknessId, "endgame" | "opening"> }[] = [{ id: "endgame" }, { id: "opening" }];

export type InspectorTab = "exercise" | "themes" | "puzzles" | "finales" | "openings" | "traps" | "progress";
/** The trainings outside your games (problem banks, endgames, traps), grouped under a single “Ateliers” tab to lighten the tab bar. */
export const ATELIERS = [
  { id: "puzzles" },
  { id: "openings" },
  { id: "traps" },
  { id: "finales" },
] as const;
export type AtelierId = (typeof ATELIERS)[number]["id"];
export const isAtelier = (tab: string): tab is AtelierId => ATELIERS.some((atelier) => atelier.id === tab);
/** Progress (with the diagnosis) and My mistakes: the two views of your games, grouped under the “Mon jeu” tab. */
export const BILAN = [
  { id: "progress" },
  { id: "themes" },
] as const;
export type BilanId = (typeof BILAN)[number]["id"];
export const isBilan = (tab: string): tab is BilanId => BILAN.some((entry) => entry.id === tab);
