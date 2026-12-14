import { L } from "./hints/core";

/** Fetches a month's games from Chess.com's public API (no key). Returns the raw PGN and the number of games. */
export async function fetchChessComMonth(username: string, year: number, month: number, signal?: AbortSignal, allowEmpty = false): Promise<{ pgn: string; games: number; skipped: number }> {
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,50}$/.test(name)) throw new Error(L("Pseudo Chess.com invalide.", "Invalid Chess.com username."));
  const url = `https://api.chess.com/pub/player/${name}/games/${year}/${String(month).padStart(2, "0")}/pgn`;
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new Error(L("Impossible de joindre Chess.com. Vérifie ta connexion, ou télécharge le PGN à la main.", "Could not reach Chess.com. Check your connection, or download the PGN by hand."));
  }
  if (response.status === 404 && allowEmpty) return { pgn: "", games: 0, skipped: 0 };
  if (response.status === 404) throw new Error(L(`Aucun joueur ou aucun mois trouvé pour “${name}” (${String(month).padStart(2, "0")}/${year}).`, `No player or no month found for “${name}” (${String(month).padStart(2, "0")}/${year}).`));
  if (!response.ok) throw new Error(L(`Chess.com a répondu avec une erreur (${response.status}).`, `Chess.com responded with an error (${response.status}).`));
  const all = (await response.text()).trim().split(/\n\s*\n(?=\[Event\s+")/).filter((chunk) => chunk.trim());
  // Games against the Chess.com coach / bots: we do not import them.
  const kept = all.filter((chunk) => !/^\[Event\s+"[^"]*(computer|coach|bot)/im.test(chunk) && !/^\[Link\s+"[^"]*\/computer\//im.test(chunk));
  const pgn = kept.join("\n\n");
  const games = kept.length;
  const skipped = all.length - kept.length;
  if (!games && !allowEmpty) throw new Error(L(`Aucune partie pour “${name}” en ${String(month).padStart(2, "0")}/${year}.`, `No games for “${name}” in ${String(month).padStart(2, "0")}/${year}.`));
  return { pgn, games, skipped };
}

/**
 * Games between two dates (YYYY-MM-DD, bounds included): one call per month, then a filter on the Date tag.
 * `allowEmpty` (automatic sync): a period without a game returns an empty PGN instead of an error.
 */
export async function fetchChessComRange(username: string, from: string, to: string, signal?: AbortSignal, allowEmpty = false): Promise<{ pgn: string; games: number; skipped: number }> {
  if (!from || !to || from > to) throw new Error(L("Période invalide : la date de début doit précéder la date de fin.", "Invalid period: the start date must come before the end date."));
  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  const months = (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1;
  if (months > 36) throw new Error(L("Période trop longue (36 mois maximum).", "Period too long (36 months maximum)."));
  const chunks: string[] = [];
  let skipped = 0;
  let firstError: Error | null = null;
  for (let index = 0; index < months; index++) {
    const absolute = fromYear * 12 + (fromMonth - 1) + index;
    try {
      const month = await fetchChessComMonth(username, Math.floor(absolute / 12), (absolute % 12) + 1, signal, allowEmpty);
      skipped += month.skipped;
      chunks.push(...month.pgn.split(/\n\s*\n(?=\[Event\s+")/).filter((chunk) => chunk.trim()));
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
      firstError ??= cause instanceof Error ? cause : new Error(L("Récupération impossible.", "Could not fetch the games."));
    }
  }
  const kept = chunks.filter((chunk) => {
    const date = /^\[Date\s+"(\d{4})\.(\d{2})\.(\d{2})"/m.exec(chunk);
    if (!date) return true;
    const iso = `${date[1]}-${date[2]}-${date[3]}`;
    return iso >= from && iso <= to;
  });
  if (!kept.length && allowEmpty && !firstError) return { pgn: "", games: 0, skipped };
  if (!kept.length) throw firstError ?? new Error(L(`Aucune partie pour “${username.trim()}” entre le ${from} et le ${to}.`, `No games for “${username.trim()}” between ${from} and ${to}.`));
  return { pgn: kept.join("\n\n"), games: kept.length, skipped };
}
