import { DAY_MS } from "./numbers";

/** Date of the last backup made on this device, shown in the Settings. Specific to the device, so it is not in the backup. */
export const LAST_BACKUP_KEY = "chessgraal-backup-reminder-v1";

export function markBackupDone(now = new Date()): void {
  try { localStorage.setItem(LAST_BACKUP_KEY, JSON.stringify({ lastBackupAt: now.toISOString() })); } catch { /* storage full or unavailable: the date is not remembered */ }
}

/** Number of whole days since the last backup, `null` if none was made on this device. */
export function daysSinceBackup(now = new Date()): number | null {
  try {
    const time = Date.parse(JSON.parse(localStorage.getItem(LAST_BACKUP_KEY) ?? "null")?.lastBackupAt);
    return Number.isNaN(time) ? null : Math.floor((now.getTime() - time) / DAY_MS);
  } catch {
    return null;
  }
}
