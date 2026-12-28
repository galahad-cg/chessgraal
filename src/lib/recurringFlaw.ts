import { getActiveLanguage } from "../i18n";
import { localizedFields } from "../i18n/labels";
import { positionalDefect, type DefectKind } from "./hints";
import { moveCache } from "./moveFacts";
import type { ReviewMove } from "./types";

/** A flaw seen only once is an accident: it has to come back to become a point to work on. */
const MIN_REPEATS = 2;

/** Blunders are played on tactics: they say nothing about how to place one's pieces. */
const POSITIONAL_ERRORS = ["inaccuracy", "mistake"];

const REPEATS = ["", "", "Deux fois", "Trois fois", "Quatre fois", "Cinq fois"];
const REPEATS_EN = ["", "", "Twice", "Three times", "Four times", "Five times"];

/** In order of severity: on a tie, the first one wins. */
export const FLAWS: { kinds: DefectKind[]; label: string; did: string; advice: string }[] = ([
  { kinds: ["king"], label: "Ton roi", did: "tu as affaibli ton roi", advice: "Mets-le à l’abri avant de regarder ailleurs." },
  { kinds: ["pawns"], label: "Tes pions", did: "tu as abîmé tes pions", advice: "Avant de prendre ou de pousser, regarde la structure qui reste." },
  { kinds: ["squares"], label: "Tes cases et tes colonnes", did: "tu as cédé une case ou une colonne", advice: "Avant de pousser un pion, regarde ce qu’il cessait de garder." },
  { kinds: ["bishops"], label: "Ta paire de fous", did: "tu as cédé la paire de fous sans nécessité", advice: "Garde tes deux fous tant que rien ne t’oblige à les échanger." },
  { kinds: ["pieces"], label: "L’activité de tes pièces", did: "une de tes pièces a perdu du temps ou de la place", advice: "Cherche celle qui joue le moins, et améliore-la." },
] as { kinds: DefectKind[]; label: string; did: string; advice: string }[]).map((flaw) => localizedFields(flaw, ["label", "did", "advice"]));

/** The reply captures elsewhere than on the move's square: it is material falling, not a positional flaw. */
function losesMaterial(move: ReviewMove): boolean {
  if (!move.refutationUci) return false;
  const target = move.refutationUci.slice(2, 4);
  const board = move.fenAfter.split(" ")[0].split("/").map((row) => row.replace(/\d/g, (empty) => ".".repeat(Number(empty))));
  const piece = board[8 - Number(target[1])][target.charCodeAt(0) - 97];
  return piece !== "." && target !== move.uci.slice(2, 4);
}

const moveList = (numbers: number[]) => `${numbers.slice(0, -1).join(", ")} ${getActiveLanguage() === "fr" ? "et" : "and"} ${numbers.at(-1)}`;

/**
 * Families already computed, per move: Training asks for them for its statistics then for its exercises, and again at
 * each language change. The family depends only on the position and the moves, never modified after the analysis.
 */
const kindCache = moveCache<DefectKind | null>("flaw");

/** The positional flaw of this move, if it has one that matters. */
function defectKind(move: ReviewMove): DefectKind | null {
  if (!move.bestUci || !POSITIONAL_ERRORS.includes(move.classification) || losesMaterial(move)) return null;
  let kind = kindCache.get(move);
  if (kind === undefined) {
    kind = positionalDefect(move.fenBefore, move.uci, move.bestUci, move.refutationUci ? [move.refutationUci] : undefined)?.kind ?? null;
    kindCache.set(move, kind);
  }
  return kind;
}

/** The flaw family of this move, under the name displayed in Progress. */
export function flawLabel(move: ReviewMove): string | null {
  const kind = defectKind(move);
  return (kind && FLAWS.find((flaw) => flaw.kinds.includes(kind))?.label) ?? null;
}

/** Each flaw family with the numbers of the `color` moves where it appears. */
function flawsIn(moves: ReviewMove[], color: "w" | "b") {
  const seen = new Map<DefectKind, number[]>();
  for (const move of moves) {
    const kind = move.color === color ? defectKind(move) : null;
    if (kind) seen.set(kind, [...(seen.get(kind) ?? []), move.moveNumber]);
  }
  return FLAWS.map((flaw) => ({ ...flaw, numbers: flaw.kinds.flatMap((kind) => seen.get(kind) ?? []).sort((a, b) => a - b) }));
}

/** The flaw that comes back most in the `color` moves: a single thing to work on, or nothing if none repeats. */
export function recurringFlaw(moves: ReviewMove[], color: "w" | "b"): string | null {
  const counted = flawsIn(moves, color);
  const worst = counted.reduce((top, flaw) => (flaw.numbers.length > top.numbers.length ? flaw : top));
  if (worst.numbers.length < MIN_REPEATS) return null;
  if (getActiveLanguage() !== "fr") return `${REPEATS_EN[worst.numbers.length] ?? `${worst.numbers.length} times`}, at moves ${moveList(worst.numbers)}, ${worst.did}. ${worst.advice}`;
  const times = REPEATS[worst.numbers.length] ?? `${worst.numbers.length} fois`;
  return `${times}, aux coups ${moveList(worst.numbers)}, ${worst.did}. ${worst.advice}`;
}

/** Training session: `flaw` names the flaw worked on, `held` counts the positions solved on the first try, with no hint. */
export type FlawSession = { id: string; status: string; planned: number; flaw?: string; held?: number };

/** What Galahad says at the end of a session on a flaw: the score, compared with the last finished session on this flaw. */
export function flawSessionVerdict(session: FlawSession, history: FlawSession[]): string | null {
  if (!session.flaw) return null;
  const held = session.held ?? 0;
  if (getActiveLanguage() !== "fr") return flawSessionVerdictEn(session, history);
  const score = `${session.flaw} : ${held} sur ${session.planned} du premier coup, sans indice`;
  const previous = history.find((past) => past.id !== session.id && past.status === "completed" && past.flaw === session.flaw);
  if (!previous) return `${score}. La prochaine séance dira si ce point recule.`;
  const before = previous.held ?? 0;
  // Sessions do not always have the same number of positions: we compare proportions.
  const gain = held * previous.planned - before * session.planned;
  const verdict = gain > 0 ? "Ce point recule." : gain < 0 ? "Ce point résiste encore." : held === session.planned ? "Ce point tient." : "Ce point n’a pas bougé.";
  return `${score}, contre ${before} sur ${previous.planned} la dernière fois. ${verdict}`;
}

function flawSessionVerdictEn(session: FlawSession, history: FlawSession[]): string {
  const held = session.held ?? 0;
  const score = `${session.flaw}: ${held} out of ${session.planned} first time, without a hint`;
  const previous = history.find((past) => past.id !== session.id && past.status === "completed" && past.flaw === session.flaw);
  if (!previous) return `${score}. The next session will show whether this point is improving.`;
  const before = previous.held ?? 0;
  const gain = held * previous.planned - before * session.planned;
  const verdict = gain > 0 ? "This point is improving." : gain < 0 ? "This point is still a problem." : held === session.planned ? "This point is holding." : "This point has not moved.";
  return `${score}, against ${before} out of ${previous.planned} last time. ${verdict}`;
}

export type FlawStat = { label: string; advice: string; games: number };

type FlawSample = { color: "w" | "b"; moves: { move: ReviewMove }[] };

/**
 * Computes in advance the flaw family of the moves of slice `part` (out of `parts`) of the games, so that `flawStats`
 * only has to read the cache: the computation is spread over several tasks without changing the result.
 */
export function prepareFlawStats(samples: FlawSample[], part: number, parts: number): void {
  const from = Math.floor((part * samples.length) / parts);
  const to = Math.floor(((part + 1) * samples.length) / parts);
  for (const sample of samples.slice(from, to)) for (const { move } of sample.moves) if (move.color === sample.color) defectKind(move);
}

/** Computes (and caches) the flaw family of one move, for callers that spread the work over time-boxed batches. */
export function warmFlawKind(move: ReviewMove): void {
  defectKind(move);
}

/** What comes back from one game to the next: the families seen in at least two games, from the most frequent to the least. */
export function flawStats(samples: FlawSample[]): FlawStat[] {
  const perGame = samples.map((sample) => flawsIn(sample.moves.map(({ move }) => move), sample.color));
  return FLAWS
    .map(({ label, advice }, index) => ({ label, advice, games: perGame.filter((flaws) => flaws[index].numbers.length > 0).length }))
    .filter(({ games }) => games >= MIN_REPEATS)
    .sort((first, second) => second.games - first.games);
}
