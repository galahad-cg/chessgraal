import type { LibraryGame } from "./library";
import { L, inFrench } from "./hints/core";
import { plainText } from "./gameOpening";

/**
 * What a line of the Games page shows of a game, read from the PGN headers without replaying the moves:
 * 122 games must display without loading chess.js game by game.
 */
export type Outcome = "win" | "loss" | "draw" | "finished" | "open";

export type GameSummary = {
  /** Followed player's side; null if they did not play this game or if none is set. */
  side: "w" | "b" | null;
  outcome: Outcome;
  opponent: string;
  opponentElo: string;
  cadence: string;
  ending: string;
  moves: number;
};

const OUTCOME_FR: Record<Outcome, string> = { win: "Victoire", loss: "Défaite", draw: "Nulle", finished: "Terminée", open: "En cours" };
const OUTCOME_EN: Record<Outcome, string> = { win: "Win", loss: "Loss", draw: "Draw", finished: "Finished", open: "In progress" };
export const outcomeLabel = (outcome: Outcome): string => (inFrench() ? OUTCOME_FR : OUTCOME_EN)[outcome];

/** Abbreviated result: V · D · N in French, W · L · D in English. */
export const recordLetters = (): { win: string; loss: string; draw: string } => (inFrench() ? { win: "V", loss: "D", draw: "N" } : { win: "W", loss: "L", draw: "D" });

function pgnTag(pgn: string, name: string): string {
  return new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, "m").exec(pgn)?.[1]?.trim() ?? "";
}

function validElo(value: string): string {
  return /^[1-9]\d*$/.test(value) ? value : "";
}

/** “900+10” → “15+10”, “600” → “10+0”, “1/86400” → “1 j”. */
export function formatCadence(timeControl: string): string {
  const daily = /^1\/(\d+)$/.exec(timeControl);
  if (daily) return `${Math.round(Number(daily[1]) / 86400)} ${L("j", "d")}`;
  const live = /^(\d+)(?:\+(\d+))?$/.exec(timeControl);
  if (!live) return "";
  const minutes = String(Math.round((Number(live[1]) / 60) * 100) / 100);
  return `${minutes}+${live[2] ?? 0}`;
}

/** How the game ended, in one word; French and English PGNs are recognised. */
export function formatEnding(termination: string): string {
  const text = termination.toLowerCase();
  if (/\bpat\b|stalemate/.test(text)) return L("Pat", "Stalemate");
  if (/échec et mat|checkmate/.test(text)) return L("Mat", "Mate");
  if (/abandon|resign/.test(text)) return L("Abandon", "Resignation");
  if (/temps|time/.test(text)) return L("Temps", "Time");
  if (/répétition|repetition/.test(text)) return L("Répétition", "Repetition");
  if (/accord|agreement/.test(text)) return L("Accord", "Agreement");
  if (/matériel|insufficient/.test(text)) return L("Matériel", "Material");
  return "";
}

/**
 * Square of the king of the side that resigned, in the final position; null if the game did not end by resignation.
 * Chess.com spells it out (“won by resignation”, “a gagné par abandon”); Lichess writes “Normal”: game won
 * without mate on the last move.
 */
export function resignedKingSquare(headers: Record<string, string | undefined>, lastSan: string | undefined, finalFen: string | undefined): string | null {
  const result = headers.Result;
  if ((result !== "1-0" && result !== "0-1") || !lastSan || !finalFen || lastSan.endsWith("#")) return null;
  const termination = (headers.Termination ?? "").trim().toLowerCase();
  if (!/abandon|resign/.test(termination) && termination !== "normal") return null;
  const king = result === "1-0" ? "k" : "K";
  const rows = finalFen.split(" ")[0].split("/");
  for (let row = 0; row < rows.length; row++) {
    let file = 0;
    for (const char of rows[row]) {
      if (/\d/.test(char)) file += Number(char);
      else if (char === king) return `${"abcdefgh"[file]}${8 - row}`;
      else file++;
    }
  }
  return null;
}

/** Number of full moves: the last number in the moves text, comments and clocks removed. */
export function countMoves(pgn: string): number {
  const moveText = pgn.replace(/^\[.*\]\s*$/gm, "").replace(/\{[^}]*\}/g, " ");
  const numbers = [...moveText.matchAll(/(\d+)\.+/g)];
  return Number(numbers.at(-1)?.[1] ?? 0);
}

export function summarizeGame(game: LibraryGame, player: string): GameSummary {
  const tracked = player.trim().toLowerCase();
  const side = !tracked ? null : game.white.toLowerCase().includes(tracked) ? "w" : game.black.toLowerCase().includes(tracked) ? "b" : null;
  const decided = game.result === "1-0" || game.result === "0-1";
  const won = (side === "w" && game.result === "1-0") || (side === "b" && game.result === "0-1");
  const outcome: Outcome = game.result === "1/2-1/2" ? "draw" : !decided ? "open" : !side ? "finished" : won ? "win" : "loss";
  return {
    side,
    outcome,
    opponent: side === "w" ? game.black : side === "b" ? game.white : "",
    opponentElo: side ? validElo(pgnTag(game.pgn, side === "w" ? "BlackElo" : "WhiteElo")) : "",
    cadence: formatCadence(pgnTag(game.pgn, "TimeControl")),
    ending: formatEnding(pgnTag(game.pgn, "Termination")),
    moves: countMoves(game.pgn),
  };
}

export type Record3 = { win: number; loss: number; draw: number };

export function recordOf(outcomes: Outcome[]): Record3 {
  const count = (outcome: Outcome) => outcomes.filter((item) => item === outcome).length;
  return { win: count("win"), loss: count("loss"), draw: count("draw") };
}

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();
/** Date formatter in the active language (fr-FR or en-GB), cached. */
function formatter(options: Intl.DateTimeFormatOptions, locale = inFrench() ? "fr-FR" : "en-GB"): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let found = FORMATTERS.get(key);
  if (!found) { found = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }); FORMATTERS.set(key, found); }
  return found;
}

function parseDate(date: string): Date | null {
  const match = /^(\d{4})[.-](\d{2})[.-](\d{2})$/.exec(date);
  if (!match) return null;
  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** “October 2026”: the title of the group of games. */
export function monthLabel(date: string): string {
  const parsed = parseDate(date);
  if (!parsed) return L("Date inconnue", "Unknown date");
  const label = formatter({ month: "long", year: "numeric" }).format(parsed);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Month title always in French: stable key of the collapsed months (already saved in local storage), whatever the displayed language. */
export function monthKey(date: string): string {
  const parsed = parseDate(date);
  if (!parsed) return "Date inconnue";
  const label = formatter({ month: "long", year: "numeric" }, "fr-FR").format(parsed);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dayLabel(date: string, withYear = false): string {
  const parsed = parseDate(date);
  if (!parsed) return "-";
  return formatter(withYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" }).format(parsed);
}

/** “1er nov.” and “1 nov”, “13-11” and “13/11” are the same search: no accent, no abbreviation dot, no “1er”, one separator. */
const searchForm = (text: string) => plainText(text).replace(/\./g, "").replace(/\b1er\b/g, "1").replace(/(\d)-(?=\d)/g, "$1/").replace(/\s+/g, " ").trim();

/** Does the search name this date as it is read (“13 nov”, “novembre 2026”, “13/11”)? The PGN spelling (2026.11.13) is left to the plain text search. */
export function dateMatchesQuery(date: string, query: string): boolean {
  const parsed = parseDate(date);
  const wanted = searchForm(query);
  if (!parsed || !wanted) return false;
  const words = [dayLabel(date, true), formatter({ day: "numeric", month: "long", year: "numeric" }).format(parsed)];
  const numbers = [`${parsed.getUTCDate()}/${parsed.getUTCMonth() + 1}/${parsed.getUTCFullYear()}`, formatter({ day: "2-digit", month: "2-digit", year: "numeric" }).format(parsed)];
  // From the start of a word or of a number only: “3 nov” is not the 13th, “1/11” is not 11/11.
  return words.some((form) => ` ${searchForm(form)}`.includes(` ${wanted}`)) || numbers.some((form) => `/${form}`.includes(`/${wanted}`));
}
