import { useState } from "react";
import { useI18n } from "../../hooks/useI18n";
import { getOwnPlayer } from "../../lib/defaultPlayer";
import { loadSyncAccounts, rememberDefaultPlayerAccount, SITE_LABEL, type SyncChoice, type SyncSite } from "../../lib/gameSync";

/**
 * “Récupérer”: fetches the new games of the accounts remembered at import (all by default, or a single platform
 * from the ⋯ menu). With no remembered account, the username from the settings is used; with no username, the user is sent to the import.
 */
export function useSyncAction(onSync: (choice: SyncChoice) => void, onImport?: () => void, onNotice?: (message: string) => void) {
  const { t } = useI18n();
  const [accounts, setAccounts] = useState(loadSyncAccounts);
  const defaultPlayer = getOwnPlayer();
  /** Targeted platforms: “all” = remembered accounts (Chess.com if none). */
  function sitesOf(choice: SyncChoice): SyncSite[] {
    return choice === "all" ? (accounts.length ? accounts.map((account) => account.site) : ["chesscom"]) : [choice];
  }
  /** Accounts queried, for the tooltip. */
  function hintOf(choice: SyncChoice): string {
    return sitesOf(choice).map((site) => {
      const name = accounts.find((account) => account.site === site)?.username ?? defaultPlayer;
      return name ? `${SITE_LABEL[site]} “${name}”` : null;
    }).filter(Boolean).join(", ") || t("library.syncSetup");
  }
  function run(choice: SyncChoice) {
    const missing = sitesOf(choice).filter((site) => !accounts.some((account) => account.site === site));
    if (missing.length && !missing.every((site) => rememberDefaultPlayerAccount(site))) {
      // With no username, the user is sent to the import: the banner explains why.
      onNotice?.(t("library.syncSetup"));
      return onImport?.();
    }
    if (missing.length) setAccounts(loadSyncAccounts());
    onSync(choice);
  }
  /** Nothing to fetch and no import to send the user to: no button. */
  const available = accounts.length > 0 || Boolean(defaultPlayer) || Boolean(onImport);
  /** An account is remembered: fetching is then the everyday gesture, ahead of importing. */
  const linked = accounts.length > 0;
  return { run, hintOf, available, linked };
}

export type SyncAction = ReturnType<typeof useSyncAction>;
