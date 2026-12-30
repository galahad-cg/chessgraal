import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKUP_KEYS } from "../lib/backup";

/** `chessgraal-…` keys deliberately absent from the backup: caches that rebuild themselves, transient or device-specific states. */
const NOT_BACKED_UP: Record<string, string> = {
  "chessgraal-engine-evaluation-cache-v2": "cache d'évaluations, se reconstruit",
  "chessgraal-candidate-lines-v1": "cache des variantes du Bilan, se reconstruit",
  "chessgraal-analysis-running-v1": "analyse en cours à reprendre après un rechargement, transitoire",
  "chessgraal-review-gesture-hint-v1": "aide gestuelle déjà vue, sans valeur",
  "chessgraal-training-tab": "onglet de l'Entraînement affiché en dernier, préférence d'affichage sans valeur",
  "chessgraal-variants-open-v1": "variantes Stockfish dépliées ou non, préférence d'affichage sans valeur",
  "chessgraal-native-voice-v1": "voix choisie sur ce téléphone : ses identifiants changent d'un appareil à l'autre",
  "chessgraal-voice-engine-v1": "ancien moteur de voix, effacé au lancement",
  "chessgraal-persist-asked-v1": "question du stockage persistant déjà posée, propre à l'appareil",
  "chessgraal-backup-reminder-v1": "date de sauvegarde, propre à l'appareil",
  "chessgraal-galahad-voice-v1": "ancien cache du modèle vocal (Cache Storage), effacé au lancement",
  "chessgraal-voice-v1": "ancienne base IndexedDB du modèle vocal, effacée au lancement",
  "chessgraal-voice-v2": "ancienne base IndexedDB du modèle vocal, effacée au lancement",
  "chessgraal-reminder-weakness-v1": "point faible nommé dans la notification, se recalcule depuis le Diagnostic",
  "chessgraal-paused-session-v1": "séance interrompue à reprendre, transitoire (clés de positions de cet appareil)",
  "chessgraal-position-session-v1": "board and line left open in Position, a transient state of this device",
  "chessgraal-analysis-speed-v1": "durée d'analyse par demi-coup mesurée sur cet appareil, propre à l'appareil",
  "chessgraal-cup-seen-v1": "weekly cup already announced on this device, a transient display state",
  "chessgraal-week-recap-v1": "last weekly recap closed on this device, a transient display state",
  "chessgraal-theme-of-day-v1": "theme suggested today, drawn again every day",
  "chessgraal-workshop-of-day-v1": "opening, trap and endgame suggested today, drawn again every day",
  "chessgraal-language-v1": "langue choisie sur cet appareil au premier lancement, propre à l'appareil",
  "chessgraal-move-facts-v1": "themes and flaws deduced from the analyses (IndexedDB), computed again when missing",
  "chessgraal-backup":"marqueur du format de fichier de sauvegarde",
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

describe("clés de stockage et sauvegarde JSON", () => {
  const used = new Set<string>();
  for (const file of sourceFiles(join(process.cwd(), "src"))) {
    for (const match of readFileSync(file, "utf8").matchAll(/["'`](chessgraal-[a-z0-9-]+)["'`]/g)) used.add(match[1]);
  }

  it("chaque clé `chessgraal-…` du code est sauvegardée ou explicitement exclue", () => {
    const forgotten = [...used].filter((key) => !(BACKUP_KEYS as readonly string[]).includes(key) && !(key in NOT_BACKED_UP));
    expect(forgotten).toEqual([]);
  });

  it("la liste des exclusions ne garde pas de clé disparue du code", () => {
    expect(Object.keys(NOT_BACKED_UP).filter((key) => !used.has(key))).toEqual([]);
  });

  it("aucune clé n'est à la fois sauvegardée et exclue", () => {
    expect(BACKUP_KEYS.filter((key) => key in NOT_BACKED_UP)).toEqual([]);
  });
});
