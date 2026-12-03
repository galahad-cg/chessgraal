import { CloudDownload } from "lucide-react";
import { useI18n } from "../../hooks/useI18n";
import type { SyncAction } from "./useSyncAction";

/** « Récupérer »: new games of all the accounts remembered at import; the platform alone is chosen in the ⋯ menu. */
export default function LibrarySyncButton({ sync, syncing }: { sync: SyncAction; syncing: boolean }) {
  const { t } = useI18n();
  if (!sync.available) return null;
  return (
    <button type="button" className="library-import-button library-sync-button" title={sync.hintOf("all")} aria-label={t("library.sync")} disabled={syncing}
      onClick={() => sync.run("all")}>
      <CloudDownload size={16} aria-hidden="true" className={syncing ? "is-pulsing" : undefined} />{t("library.sync")}
    </button>
  );
}
