import { fetchChessComRange } from "./chesscom";
import { fetchLichessRange } from "./lichess";
import { getOwnPlayer } from "./defaultPlayer";
import { DAY_MS } from "./numbers";

/**
 * The library's “Fetch” button: a Chess.com or Lichess account remembered at import is reread on demand to
 * add its new games. The period reread starts the day before the last refresh (games already known
 * are discarded by the library).
 */

export type SyncSite = "chesscom" | "lichess";
export type SyncAccount = {
  site: SyncSite;
  username: string;
  /** Last day (YYYY-MM-DD, UTC) already fetched. */
  syncedUntil: string;
};
/** Platform reread by the “Fetch” button: one site, or all the remembered accounts. */
export type SyncChoice = SyncSite | "all";

export const SYNC_KEY = "chessgraal-sync-v1";
export const SYNC_CHOICE_KEY = "chessgraal-sync-choice-v1";
/** At most one month reread at a time (account left unsynced for a long time, or import of an old period). */
const MAX_SYNC_DAYS = 31;

export const SITE_LABEL: Record<SyncSite, string> = { chesscom: "Chess.com", lichess: "Lichess" };

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function loadSyncAccounts(): SyncAccount[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SYNC_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((account): account is SyncAccount => (account?.site === "chesscom" || account?.site === "lichess") && typeof account.username === "string" && typeof account.syncedUntil === "string")
      : [];
  } catch {
    return [];
  }
}

function saveSyncAccounts(accounts: SyncAccount[]): void {
  try {
    if (accounts.length) localStorage.setItem(SYNC_KEY, JSON.stringify(accounts));
    else localStorage.removeItem(SYNC_KEY);
  } catch {
    // Optional sync: without storage, it simply does not happen.
  }
}

/** Remembers the account (one per site) after a successful import up to the day `syncedUntil`. It goes last: the import screen opens on the last one's site. */
export function rememberSyncAccount(site: SyncSite, username: string, syncedUntil: string): void {
  const name = username.trim();
  if (!name) return;
  saveSyncAccounts([...loadSyncAccounts().filter((account) => account.site !== site), { site, username: name, syncedUntil }]);
}

/**
 * No account remembered for this site but a username set: “Fetch” takes it on the chosen site and fetches the last month
 * (games already in the library are discarded) instead of sending back to the import. False if no username is set.
 */
export function rememberDefaultPlayerAccount(site: SyncSite = "chesscom", now = Date.now()): boolean {
  const name = getOwnPlayer();
  if (!name) return false;
  rememberSyncAccount(site, name, isoDay(now - MAX_SYNC_DAYS * DAY_MS));
  return true;
}

export function forgetSyncAccount(site: SyncSite): void {
  saveSyncAccounts(loadSyncAccounts().filter((account) => account.site !== site));
}

export function loadSyncChoice(): SyncChoice {
  try {
    const stored = localStorage.getItem(SYNC_CHOICE_KEY);
    return stored === "chesscom" || stored === "lichess" ? stored : "all";
  } catch {
    return "all";
  }
}

export function saveSyncChoice(choice: SyncChoice): void {
  try {
    localStorage.setItem(SYNC_CHOICE_KEY, choice);
  } catch {
    // Optional choice: without storage, it goes back to “all”.
  }
}

/** Accounts reread for this choice (all of them if the chosen site no longer has a remembered account). */
export function accountsFor(choice: SyncChoice, accounts = loadSyncAccounts()): SyncAccount[] {
  const chosen = accounts.filter((account) => account.site === choice);
  return choice === "all" || !chosen.length ? accounts : chosen;
}

/** Period to reread: the day before the last fetched day (time zones, games in progress) up to today, one month at most. */
export function syncRange(account: SyncAccount, now = Date.now()): { from: string; to: string } {
  const to = isoDay(now);
  const since = Date.parse(`${account.syncedUntil}T00:00:00Z`);
  const from = isoDay(Math.max(Number.isFinite(since) ? since - DAY_MS : 0, now - MAX_SYNC_DAYS * DAY_MS));
  return { from: from > to ? to : from, to };
}

type Fetcher = (username: string, from: string, to: string, signal?: AbortSignal, allowEmpty?: boolean) => Promise<{ pgn: string; games: number }>;
const FETCHERS: Record<SyncSite, Fetcher> = { chesscom: fetchChessComRange, lichess: fetchLichessRange };

/** Rereads an account and advances its date; an error (network, site) is returned without touching the date. */
export async function syncAccount(account: SyncAccount, now = Date.now(), fetchers: Record<SyncSite, Fetcher> = FETCHERS): Promise<{ pgn: string; games: number }> {
  const { from, to } = syncRange(account, now);
  const result = await fetchers[account.site](account.username, from, to, undefined, true);
  saveSyncAccounts(loadSyncAccounts().map((stored) => (stored.site === account.site ? { ...stored, syncedUntil: to } : stored)));
  return result;
}
