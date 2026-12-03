import { DAY_MS } from "./numbers";

/**
 * Backup reminder: the data lives only in the browser, a regular JSON file is the only real protection.
 * The state is specific to the device: it is therefore not in the backup (see BACKUP_KEYS).
 */
export const BACKUP_REMINDER_KEY = "chessgraal-backup-reminder-v1";

/** Delay without a backup after which we remind, and duration of « Plus tard ». */
export const REMINDER_AFTER_DAYS = 30;
export const SNOOZE_DAYS = 7;

export type BackupReminderState = {
  /** Last backup downloaded on this device. */
  lastBackupAt?: string;
  /** First time data was seen without a backup: the count starts from there. */
  since?: string;
  /** « Plus tard »: no reminder before this date. */
  snoozedUntil?: string;
};

const isDate = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

export function loadReminderState(): BackupReminderState {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BACKUP_REMINDER_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object") return {};
    const { lastBackupAt, since, snoozedUntil } = parsed as Record<string, unknown>;
    return {
      ...(isDate(lastBackupAt) && { lastBackupAt }),
      ...(isDate(since) && { since }),
      ...(isDate(snoozedUntil) && { snoozedUntil }),
    };
  } catch {
    return {};
  }
}

function saveReminderState(state: BackupReminderState): void {
  try { localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify(state)); } catch { /* storage full or unavailable: no reminder */ }
}

export function markBackupDone(now = new Date()): void {
  saveReminderState({ lastBackupAt: now.toISOString() });
}

export function snoozeBackupReminder(now = new Date()): void {
  saveReminderState({ ...loadReminderState(), snoozedUntil: new Date(now.getTime() + SNOOZE_DAYS * DAY_MS).toISOString() });
}

export function forgetBackupReminder(): void {
  try { localStorage.removeItem(BACKUP_REMINDER_KEY); } catch { /* stockage indisponible */ }
}

/** Number of whole days since the last backup, `null` if none was made on this device. */
export function daysSinceBackup(state: BackupReminderState, now = new Date()): number | null {
  return state.lastBackupAt ? Math.floor((now.getTime() - Date.parse(state.lastBackupAt)) / DAY_MS) : null;
}

/**
 * Should the backup be reminded? Only if there is data to lose, the last backup (or the first
 * sight of unsaved data) is more than 30 days old and the user has not said « Plus tard » recently.
 */
export function isBackupReminderDue(hasData: boolean, now = new Date()): boolean {
  if (!hasData) return false;
  const state = loadReminderState();
  if (!state.lastBackupAt && !state.since) {
    saveReminderState({ since: now.toISOString() });
    return false;
  }
  if (state.snoozedUntil && Date.parse(state.snoozedUntil) > now.getTime()) return false;
  const reference = Date.parse(state.lastBackupAt ?? state.since!);
  return now.getTime() - reference >= REMINDER_AFTER_DAYS * DAY_MS;
}
