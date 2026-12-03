import { Capacitor } from "@capacitor/core";
import { Clock, Download } from "lucide-react";
import { useState } from "react";
import { downloadBackup } from "../lib/backup";
import { useI18n } from "../hooks/useI18n";
import { daysSinceBackup, isBackupReminderDue, loadReminderState, snoozeBackupReminder } from "../lib/backupReminder";

/** Discreet banner at the top of the game list when the last JSON backup is more than 30 days old. */
export default function BackupReminder({ hasData }: { hasData: boolean }) {
  // Evaluated once per visit: the banner neither appears nor disappears by itself while the user is working.
  const { t } = useI18n();
  const [due, setDue] = useState(() => isBackupReminderDue(hasData));
  // Android app: no reminder (no mobile app does one; Android's automatic backup covers a change of phone). Export stays in the settings.
  if (!due || Capacitor.isNativePlatform()) return null;

  const days = daysSinceBackup(loadReminderState());
  return (
    <aside className="backup-reminder" role="status">
      <p>
        {days === null ? t("backup.noneYet") : t("backup.daysAgo", { days })}{t("backup.protect")}
      </p>
      <span>
        <button type="button" className="secondary-button" title={t("backup.nowTitle")} onClick={() => { void downloadBackup().then(() => setDue(false)).catch(() => undefined); }}><Download size={16} aria-hidden="true" />{t("backup.now")}</button>{" "}
        <button type="button" className="secondary-button" onClick={() => { snoozeBackupReminder(); setDue(false); }}><Clock size={16} aria-hidden="true" />{t("backup.later")}</button>
      </span>
    </aside>
  );
}
