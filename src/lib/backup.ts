import { L } from "./hints/core";
import { exportRawAnalyses, importRawAnalyses } from "./analysisStore";
import { markBackupDone } from "./lastBackup";
import { downloadTextFile } from "./download";

const ANALYSES_KEY = "chessgraal-analyses";

/** Keys saved (localStorage, except the analyses, which may live in IndexedDB) (the evaluation cache is deliberately excluded: it rebuilds itself). */
export const BACKUP_KEYS = [
  "chessgraal-library",
  "chessgraal-history",
  "chessgraal-analyses",
  "chessgraal-coach-exercises-v1",
  "chessgraal-training-sessions-v1",
  "chessgraal-training-player-v1",
  "chessgraal-training-plan-v1",
  "chessgraal-adaptive-v1",
  "chessgraal-puzzles-v1",
  "chessgraal-puzzle-daily-v1",
  "chessgraal-puzzle-timed-v1",
  "chessgraal-notes-v1",
  "chessgraal-endgames-v1",
  "chessgraal-repertoire-v1",
  "chessgraal-calc-v1",
  "chessgraal-traps-v1",
  "chessgraal-mastery-v1",
  "chessgraal-medals-shown-v1",
  "chessgraal-opening-study-v1",
  "chessgraal-opening-vary-v1",
  "chessgraal-favorites-v1",
  "chessgraal-threat-reading-v1",
  "chessgraal-move-ideas-v1",
  "chessgraal-library-filters-v1",
  "chessgraal-library-collapsed-months-v1",
  "chessgraal-opened-games-v1",
  "chessgraal-arrow-gesture-taught-v1",
  "chessgraal-review-settings-v1",
  "chessgraal-analysis-depth-v1",
  "chessgraal-default-player-v1",
  "chessgraal-sync-v1",
  "chessgraal-sync-choice-v1",
  "chessgraal-positions-v1",
  "chessgraal-position-galahad-v1",
] as const;

const BACKUP_APP = "chessgraal-backup";
const BACKUP_VERSION = 1;

type Backup = { app: typeof BACKUP_APP; version: number; exportedAt: string; data: Record<string, string> };

/** JSON snapshot of all of the user's local data. */
export function createBackup(): string {
  const data: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    const value = key === ANALYSES_KEY ? exportRawAnalyses() : localStorage.getItem(key);
    if (value !== null) data[key] = value;
  }
  const backup: Backup = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
  return JSON.stringify(backup);
}

/** Downloads the backup and records the date for the reminder. */
export async function downloadBackup(now = new Date()): Promise<void> {
  await downloadTextFile(`chessgraal-${L("sauvegarde", "backup")}-${now.toISOString().slice(0, 10)}.json`, createBackup(), "application/json");
  markBackupDone(now);
}

/**
 * Restores a backup: the keys present in the file replace the local data, the others are kept.
 * Everything is validated before the first write; returns the number of keys restored.
 */
export async function restoreBackup(content: string): Promise<number> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(L("Ce fichier n’est pas une sauvegarde Chessgraal valide.", "This file is not a valid Chessgraal backup."));
  }
  const backup = parsed as Partial<Backup> | null;
  if (!backup || backup.app !== BACKUP_APP || typeof backup.version !== "number" || !backup.data || typeof backup.data !== "object") {
    throw new Error(L("Ce fichier n’est pas une sauvegarde Chessgraal valide.", "This file is not a valid Chessgraal backup."));
  }
  if (backup.version > BACKUP_VERSION) {
    throw new Error(L("Cette sauvegarde vient d’une version plus récente de Chessgraal.", "This backup comes from a newer version of Chessgraal."));
  }
  const entries: [string, string][] = [];
  for (const key of BACKUP_KEYS) {
    const value = (backup.data as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (typeof value !== "string") throw new Error(L(`Sauvegarde corrompue (${key}).`, `Corrupted backup (${key}).`));
    try {
      JSON.parse(value);
    } catch {
      throw new Error(L(`Sauvegarde corrompue (${key}).`, `Corrupted backup (${key}).`));
    }
    entries.push([key, value]);
  }
  if (entries.length === 0) throw new Error(L("La sauvegarde ne contient aucune donnée.", "The backup contains no data."));
  // All-or-nothing restore: on failure (quota…), the previous values are put back.
  const previous = new Map<string, string | null>();
  const previousAnalyses = exportRawAnalyses();
  let analysesWritten = false;
  try {
    for (const [key, value] of entries) {
      if (key === ANALYSES_KEY) continue;
      previous.set(key, localStorage.getItem(key));
      localStorage.setItem(key, value);
    }
    const analyses = entries.find(([key]) => key === ANALYSES_KEY);
    if (analyses) {
      analysesWritten = true;
      await importRawAnalyses(analyses[1]);
    }
  } catch (error) {
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        // Best effort: we keep restoring the other keys.
      }
    }
    if (analysesWritten && previousAnalyses !== null) await importRawAnalyses(previousAnalyses).catch(() => undefined);
    throw new Error(L(`Restauration annulée, données précédentes conservées : ${error instanceof Error ? error.message : "écriture impossible"}`, `Restore cancelled, previous data kept: ${error instanceof Error ? error.message : "write failed"}`));
  }
  return entries.length;
}
