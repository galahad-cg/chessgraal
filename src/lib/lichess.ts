import { DAY_MS } from "./numbers";
import { L } from "./hints/core";
import { dayLabel } from "./gameSummary";

const MAX_GAMES = 300;

/** URL of Lichess's public API: a player's games between two dates (YYYY-MM-DD, bounds included), with clocks. */
export function lichessGamesUrl(username: string, from: string, to: string, max = MAX_GAMES): string {
  const name = username.trim();
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(name)) throw new Error(L("Pseudo Lichess invalide.", "Invalid Lichess username."));
  const since = Date.parse(`${from}T00:00:00Z`);
  const until = Date.parse(`${to}T00:00:00Z`) + DAY_MS;
  if (!Number.isFinite(since) || !Number.isFinite(until) || since >= until) {
    throw new Error(L("Période invalide : la date de début doit précéder la date de fin.", "Invalid period: the start date must come before the end date."));
  }
  const params = new URLSearchParams({ since: String(since), until: String(until), max: String(max), clocks: "true", opening: "true", moves: "true" });
  return `https://lichess.org/api/games/user/${encodeURIComponent(name)}?${params}`;
}

/** Fetches a Lichess player's games (no key). Returns the raw PGN and the number of games (`allowEmpty`: empty period without error). */
export async function fetchLichessRange(username: string, from: string, to: string, signal?: AbortSignal, allowEmpty = false): Promise<{ pgn: string; games: number }> {
  const url = lichessGamesUrl(username, from, to);
  let response: Response;
  try {
    response = await fetch(url, { signal, headers: { Accept: "application/x-chess-pgn" } });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new Error(L("Impossible de joindre Lichess. Vérifie ta connexion, ou télécharge le PGN à la main.", "Could not reach Lichess. Check your connection, or download the PGN by hand."));
  }
  if (response.status === 404) throw new Error(L(`Aucun joueur Lichess trouvé pour “${username.trim()}”.`, `No Lichess player found for “${username.trim()}”.`));
  if (response.status === 429) throw new Error(L("Lichess limite les requêtes : réessaie dans une minute.", "Lichess is rate-limiting requests: try again in a minute."));
  if (!response.ok) throw new Error(L(`Lichess a répondu avec une erreur (${response.status}).`, `Lichess responded with an error (${response.status}).`));
  const chunks = (await response.text()).trim().split(/\n\s*\n(?=\[Event\s+")/).filter((chunk) => chunk.trim());
  if (!chunks.length && allowEmpty) return { pgn: "", games: 0 };
  if (!chunks.length) throw new Error(L(`Aucune partie pour “${username.trim()}” entre le ${dayLabel(from, true)} et le ${dayLabel(to, true)}.`, `No games for “${username.trim()}” between ${dayLabel(from, true)} and ${dayLabel(to, true)}.`));
  return { pgn: chunks.join("\n\n"), games: chunks.length };
}
