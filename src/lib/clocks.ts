import { L } from "./hints/core";

/**
 * Players' clocks,
 read from the PGN comments (`{[%clk 0:09:58.7]}`, Chess.com and Lichess format).
 *
 * No data is added to the saved analyses: the times are reread at display time from the PGN text
 * and checked against the moves of the analysed game (same number of moves, same notation). At the slightest doubt, we
 * return nothing rather than display a time that would not match the right move.
 */

export type MoveClock = { color: "w" | "b"; seconds: number | null };

export type GameClocks = {
  /** Starting time read from the TimeControl header (e.g. « 600+5 » → 600), or null if it cannot be used. */
  initial: number | null;
  /** Increment per move (e.g. « 600+5 » → 5); absent if not readable. */
  increment?: number;
  /** One element per half-move: remaining time of the player who just moved, or null if the move has no clock. */
  moves: MoveClock[];
};

const CLOCK_TAG = /\[%clk\s+(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/;
const PGN_TOKEN = /\{[^}]*\}|;[^\n]*|\$\d+|\d+\.(?:\.\.)?|[()]|[^\s{};()$]+/g;
const HEADER_LINE = /^\s*\[\w+\s+".*"\]\s*$/;

/** Time (seconds) contained in a PGN comment, or null. */
export function parseClockTag(comment: string): number | null {
  const match = CLOCK_TAG.exec(comment);
  if (!match) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isFinite(seconds) ? seconds : null;
}

/** Starting time of a « base » or « base+increment » TimeControl header; null for correspondence or staged time controls. */
export function parseTimeControlBase(timeControl: string | undefined): number | null {
  const match = /^(\d+)(?:\+\d+)?$/.exec((timeControl ?? "").trim());
  return match ? Number(match[1]) : null;
}

/** Increment of a « base+increment » TimeControl header; undefined without a readable increment. */
export function parseTimeControlIncrement(timeControl: string | undefined): number | undefined {
  const match = /^\d+\+(\d+)$/.exec((timeControl ?? "").trim());
  return match ? Number(match[1]) : undefined;
}

/** Seconds spent thinking on move `ply` (1 = first half-move): player's previous clock − clock after the move + increment. */
export function secondsSpentOnMove(clocks: GameClocks, ply: number): number | null {
  const index = ply - 1;
  const move = clocks.moves[index];
  if (!move || move.seconds === null) return null;
  let before: number | null = null;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (clocks.moves[i].color === move.color && clocks.moves[i].seconds !== null) { before = clocks.moves[i].seconds; break; }
  }
  if (before === null) before = clocks.initial;
  if (before === null) return null;
  const spent = before - move.seconds + (clocks.increment ?? 0);
  return spent >= -0.05 ? Math.max(0, spent) : null;
}

function normalizeSan(san: string): string {
  return san.replace(/[+#!?]/g, "").replace(/^0-0-0$/, "O-O-O").replace(/^0-0$/, "O-O");
}

export type ClockStatus = "ok" | "none" | "mismatch";
export type ClockInspection = { status: ClockStatus; clocks: GameClocks | null; detail: string };

/**
 * Reads the PGN clocks and explains why they are absent where applicable:
 * - « none »: no `[%clk ...]` comment in the PGN;
 * - « mismatch »: the PGN's moves do not match exactly those of the analysed game.
 */
export function inspectClocks(
  pgn: string,
  gameMoves: ReadonlyArray<{ san: string; color: "w" | "b" }>,
  headers?: Record<string, string>,
): ClockInspection {
  const lines = pgn.replace(/\r\n?/g, "\n").split("\n");
  let start = 0;
  while (start < lines.length && (HEADER_LINE.test(lines[start]) || lines[start].trim() === "")) start += 1;
  const movetext = lines.slice(start).join("\n");

  if (!/\[%clk\s/.test(movetext)) {
    return { status: "none", clocks: null, detail: L("Ce PGN ne contient pas de pendules ([%clk]) : le temps ne peut pas être affiché.", "This PGN has no clocks ([%clk]): the time cannot be shown.") };
  }

  const tokens: Array<{ san: string; seconds: number | null }> = [];
  let depth = 0;
  for (const [token] of movetext.matchAll(PGN_TOKEN)) {
    if (token === "(") { depth += 1; continue; }
    if (token === ")") { depth = Math.max(0, depth - 1); continue; }
    if (depth > 0) continue; // variations do not belong to the game played
    if (token.startsWith("{")) {
      const last = tokens[tokens.length - 1];
      if (last && last.seconds === null) last.seconds = parseClockTag(token);
      continue;
    }
    if (token.startsWith(";") || token.startsWith("$")) continue;
    if (/^\d+\.(\.\.)?$/.test(token)) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) continue;
    if (/^[!?+#=]+$/.test(token)) continue; // isolated annotations
    tokens.push({ san: token, seconds: null });
  }

  if (tokens.length !== gameMoves.length) {
    return {
      status: "mismatch",
      clocks: null,
      detail: L(`Pendules ignorées : le PGN compte ${tokens.length} coups, la partie analysée en compte ${gameMoves.length}.`, `Clocks ignored: the PGN has ${tokens.length} half-moves, the analysed game has ${gameMoves.length}.`),
    };
  }
  const differing = tokens.findIndex((token, index) => normalizeSan(token.san) !== normalizeSan(gameMoves[index].san));
  if (differing >= 0) {
    return {
      status: "mismatch",
      clocks: null,
      detail: L(`Pendules ignorées : au demi-coup ${differing + 1}, le PGN note « ${tokens[differing].san} » et l'analyse « ${gameMoves[differing].san} ».`, `Clocks ignored: at half-move ${differing + 1}, the PGN has “${tokens[differing].san}” and the analysis “${gameMoves[differing].san}”.`),
    };
  }
  if (tokens.every((token) => token.seconds === null)) {
    return { status: "none", clocks: null, detail: L("Aucune pendule exploitable n'a été trouvée dans les commentaires de ce PGN.", "No usable clock was found in this PGN's comments.") };
  }

  return {
    status: "ok",
    detail: "",
    clocks: {
      initial: parseTimeControlBase(headers?.TimeControl),
      increment: parseTimeControlIncrement(headers?.TimeControl),
      moves: tokens.map((token, index) => ({ color: gameMoves[index].color, seconds: token.seconds })),
    },
  };
}

/** Clocks of each half-move, or null if they are absent or do not match the analysed game. */
export function extractClocks(
  pgn: string,
  gameMoves: ReadonlyArray<{ san: string; color: "w" | "b" }>,
  headers?: Record<string, string>,
): GameClocks | null {
  return inspectClocks(pgn, gameMoves, headers).clocks;
}

/**
 * Remaining time of a player after `plies` half-moves: clock of their last move played, or starting time
 * if they have not yet played (null if this time is unknown).
 */
export function clockAfterPlies(clocks: GameClocks, plies: number, color: "w" | "b"): number | null {
  for (let index = Math.min(plies, clocks.moves.length) - 1; index >= 0; index -= 1) {
    const move = clocks.moves[index];
    if (move.color === color && move.seconds !== null) return move.seconds;
  }
  return clocks.initial;
}

/** « 9:58 », « 1:02:05 » or, under 10 seconds, « 0:09.8 ». */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
  if (seconds < 10) {
    const tenths = Math.floor(seconds * 10 + 1e-6);
    return `0:0${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  const total = Math.floor(seconds + 1e-6);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}
