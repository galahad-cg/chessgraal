/** Collection of the followed player's games: colour, result, date, opening family. */
import { phasesForMoves } from "./phases";
import { getDefaultPlayer } from "./defaultPlayer";
import type { AnalysisInput, GameInput, GameResult, PlayerGameSample, PlayerMove } from "./diagnosticTypes";
import { L } from "./hints/core";

/* ------------------------------------------------------------------ collection of the player's games */

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/**
 * Followed player's colour from the PGN names. Same rule as the Training Centre:
 * chosen name → exact match (case-insensitive); otherwise the default username (settings) contained in the name.
 * Returns null when the PGN does not allow it to be established: the colour is never guessed.
 */
export function resolvePlayerColor(white: string, black: string, playerName: string): "w" | "b" | null {
  const target = normalizeName(playerName);
  const whiteName = normalizeName(white);
  const blackName = normalizeName(black);
  if (target) return whiteName === target ? "w" : blackName === target ? "b" : null;
  const fallback = normalizeName(getDefaultPlayer());
  if (!fallback) return null;
  return whiteName.includes(fallback) ? "w" : blackName.includes(fallback) ? "b" : null;
}

/** Timestamp of the game from the PGN headers (UTCDate/UTCTime or Date/StartTime), or null. */
export function parsePgnTimestamp(headers: Record<string, string>): number | null {
  const date = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec((headers.UTCDate ?? headers.Date ?? "").trim());
  if (!date) return null;
  const time = /^(\d{2}):(\d{2}):(\d{2})$/.exec((headers.UTCTime ?? headers.StartTime ?? "").trim());
  const value = Date.UTC(
    Number(date[1]), Number(date[2]) - 1, Number(date[3]),
    time ? Number(time[1]) : 0, time ? Number(time[2]) : 0, time ? Number(time[3]) : 0,
  );
  return Number.isFinite(value) ? value : null;
}

export function resultForColor(result: string | undefined, color: "w" | "b"): GameResult {
  const value = (result ?? "").trim();
  if (value === "1/2-1/2") return "draw";
  if (value === "1-0") return color === "w" ? "win" : "loss";
  if (value === "0-1") return color === "b" ? "win" : "loss";
  return "unknown";
}

/** Names found in the analysed games, the one with the most games first: the user's is normally at the top. */
export function playersByGames(analyses: AnalysisInput[], games: GameInput[]): string[] {
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const gameIds = new Map<string, Set<string>>();
  for (const analysis of analyses) {
    const game = gamesById.get(analysis.gameId);
    const headers = analysis.review.game.headers ?? {};
    for (const raw of [headers.White || game?.white, headers.Black || game?.black]) {
      const name = raw?.trim();
      if (name) gameIds.set(name, (gameIds.get(name) ?? new Set()).add(analysis.gameId));
    }
  }
  return [...gameIds.keys()].sort((first, second) => gameIds.get(second)!.size - gameIds.get(first)!.size || first.localeCompare(second));
}

/**
 * Builds one sample per analysed game of the followed player (latest analysis of each game).
 * Games where the player cannot be identified are ignored. Result sorted from oldest to most recent.
 */
export function collectPlayerSamples(
  analyses: AnalysisInput[],
  games: GameInput[],
  playerName: string,
): PlayerGameSample[] {
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const latest = new Map<string, AnalysisInput>();
  for (const analysis of analyses) {
    const current = latest.get(analysis.gameId);
    if (!current || Date.parse(analysis.createdAt) > Date.parse(current.createdAt)) latest.set(analysis.gameId, analysis);
  }

  const samples: PlayerGameSample[] = [];
  for (const analysis of latest.values()) {
    const game = gamesById.get(analysis.gameId);
    const headers = analysis.review.game.headers ?? {};
    const white = headers.White || game?.white || "";
    const black = headers.Black || game?.black || "";
    const color = resolvePlayerColor(white, black, playerName);
    if (!color) continue;

    const phases = phasesForMoves(analysis.review.moves);
    const moves: PlayerMove[] = [];
    analysis.review.moves.forEach((move, index) => {
      if (move.color === color) moves.push({ move, phase: phases[index] });
    });
    if (!moves.length) continue;

    const analyzedAt = Number.isFinite(Date.parse(analysis.createdAt)) ? Date.parse(analysis.createdAt) : 0;
    const playedAt = parsePgnTimestamp(headers);
    samples.push({
      gameId: analysis.gameId,
      label: `${white || L("Blancs", "White")} - ${black || L("Noirs", "Black")}`,
      color,
      result: resultForColor(headers.Result || game?.result, color),
      playedAt,
      analyzedAt,
      timestamp: playedAt ?? analyzedAt,
      moves,
      opening: openingFamily(headers),
    });
  }
  return samples.sort((first, second) => first.timestamp - second.timestamp);
}

/* ------------------------------------------------------------------ ouvertures */

const FAMILY_END = /^(.*?(?:Defense|Defence|Opening|Game|Gambit|Attack|System|Countergambit))/i;

/** Readable opening name from the PGN headers (Opening, otherwise Chess.com's ECOUrl), reduced to its family. */
export function openingFamily(headers: Record<string, string>): string | null {
  let name = (headers.Opening ?? "").trim();
  if (!name && headers.ECOUrl) {
    const slug = headers.ECOUrl.split("/").pop() ?? "";
    name = slug.replace(/-\d+\.(..)?.*$/, "").replace(/-/g, " ").trim();
  }
  if (!name || name === "?") return null;
  name = name.split(":")[0].trim();
  const family = FAMILY_END.exec(name)?.[1] ?? name.split(/\s+/).slice(0, 2).join(" ");
  return family.replace(/\s+/g, " ").trim() || null;
}
