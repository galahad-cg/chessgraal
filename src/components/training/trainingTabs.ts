import type { WeaknessId } from "../../lib/diagnostic";

// Targeted sessions offered next to the normal session.
export const FOCUS_SESSIONS: { id: Extract<WeaknessId, "endgame" | "opening">; label: string }[] = [{ id: "endgame", label: "Finales" }, { id: "opening", label: "Ouvertures" }];

export type InspectorTab = "exercise" | "themes" | "puzzles" | "finales" | "repertoire" | "openings" | "traps" | "progress" | "diagnostic";
/** The trainings outside your games (problem banks, endgames, traps), grouped under a single « Ateliers » tab to lighten the tab bar. */
export const ATELIERS = [
  { id: "puzzles", label: "Problèmes" },
  { id: "openings", label: "Ouvertures" },
  { id: "finales", label: "Finales" },
  { id: "traps", label: "Pièges" },
] as const;
export type AtelierId = (typeof ATELIERS)[number]["id"];
export const isAtelier = (tab: string): tab is AtelierId => ATELIERS.some((atelier) => atelier.id === tab);
/** Progress, Diagnosis, My mistakes and Repertoire: four views of your games, grouped under the « Mon jeu » tab. */
export const BILAN = [
  { id: "progress", label: "Progression" },
  { id: "diagnostic", label: "Diagnostic" },
  { id: "themes", label: "Erreurs" },
  { id: "repertoire", label: "Répertoire" },
] as const;
export type BilanId = (typeof BILAN)[number]["id"];
export const isBilan = (tab: string): tab is BilanId => BILAN.some((entry) => entry.id === tab);
