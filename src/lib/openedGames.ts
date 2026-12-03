/** Games whose Review has already been opened: a game that is analysed but absent from this list is « new » in the library. */
const KEY = "chessgraal-opened-games-v1";

function read(): string[] | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(stored)) return stored.filter((id): id is string => typeof id === "string");
  } catch {
    /* unreadable value: as if nothing were recorded */
  }
  return null;
}

function write(ids: Iterable<string>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    /* storage unavailable: the tracking is not kept */
  }
}

/**
 * Games already opened. On the very first call (nothing recorded), the already analysed games count as opened:
 * only the analyses done afterwards appear as new.
 */
export function loadOpenedGames(analyzedIds: Iterable<string>): Set<string> {
  const stored = read();
  if (stored) return new Set(stored);
  const initial = new Set(analyzedIds);
  write(initial);
  return initial;
}

/** `analyzedIds` is used for bootstrapping if the library has never been opened (otherwise all the other games would pass for new). */
export function markGameOpened(gameId: string, analyzedIds: Iterable<string> = []): void {
  const opened = loadOpenedGames(analyzedIds);
  if (!opened.has(gameId)) write([...opened, gameId]);
}

export function forgetOpenedGames(): void {
  localStorage.removeItem(KEY);
}
