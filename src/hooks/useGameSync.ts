import { useCallback, useRef, useState } from "react";
import { accountsFor, SITE_LABEL, syncAccount, type SyncChoice } from "../lib/gameSync";
import type { LibraryGame } from "../lib/library";

export type SyncNotice = { games: LibraryGame[]; sites: string[]; failed: string[] };

/**
 * “Récupérer” button: rereads the saved accounts of the chosen platform (in parallel) and adds their new
 * games via `addFetched` (library); `notice` announces the result (games added, nothing new, site unreachable).
 */
export function useGameSync(addFetched: (pgn: string) => Promise<LibraryGame[]>) {
  const [notice, setNotice] = useState<SyncNotice | null>(null);
  const [syncing, setSyncing] = useState(false);
  const addRef = useRef(addFetched);
  addRef.current = addFetched;
  const runningRef = useRef(false);

  const refresh = useCallback(async (choice: SyncChoice) => {
    const accounts = accountsFor(choice);
    if (runningRef.current || !accounts.length) return;
    runningRef.current = true;
    setSyncing(true);
    setNotice(null);
    const results = await Promise.allSettled(accounts.map((account) => syncAccount(account)));
    const next: SyncNotice = { games: [], sites: [], failed: [] };
    for (const [index, result] of results.entries()) {
      const label = SITE_LABEL[accounts[index].site];
      if (result.status === "rejected") { next.failed.push(label); continue; }
      next.sites.push(label);
      if (result.value.games) next.games.push(...await addRef.current(result.value.pgn));
    }
    runningRef.current = false;
    setSyncing(false);
    setNotice(next);
  }, []);

  const dismiss = useCallback(() => setNotice(null), []);
  return { notice, syncing, refresh, dismiss };
}
