import { expectedScore } from "./accuracy";

/** Below this win-chance level (no mate), Galahad is down: his portrait fades. */
export const LIFE_CRITICAL = 8;
/** Win-chance variation (percentage points) from which a move triggers a reaction: an inaccuracy. */
export const LIFE_EFFECT_THRESHOLD = 4;
/** At the extremes (less than 8 % or more than 92 % win chance), the % hardly move any more: a mistake is measured in pawns. */
const LIFE_EDGE_PAWNS = 1.5;
/** Beyond 85 % win chance (about +2.6 pawns) before as after the move, the game is decided: no variation badge. */
const LIFE_SETTLED = 15;
/** Mate scores are encoded ±(100000 − 100 × distance): always beyond this threshold in absolute value. */
const MATE_SCORE = 90000;

export type LifeState = "alive" | "critical" | "mated" | "won";

export type GalahadLife = {
  /** Followed player's win chance, from 0 to 100. */
  win: number;
  /** Followed player's advantage in pawns; null when a mate is announced. */
  pawns: number | null;
  /** Announced mate: by whom, and in how many moves (0: the checkmate is on the board). */
  mate: { by: "me" | "opponent"; in: number } | null;
  state: LifeState;
};

/** State of Galahad (followed player) for a score from White's point of view. `undefined`: position not yet analysed, equality. */
export function lifeFromScore(whiteScore: number | undefined, playerColor: "w" | "b"): GalahadLife {
  const score = whiteScore === undefined || !Number.isFinite(whiteScore) ? 0 : playerColor === "w" ? whiteScore : -whiteScore;
  if (Math.abs(score) >= MATE_SCORE) {
    const mine = score > 0;
    const distance = Math.round((100000 - Math.abs(score)) / 100);
    const over = distance === 0;
    return {
      win: mine ? 100 : 0,
      pawns: null,
      mate: { by: mine ? "me" : "opponent", in: distance },
      state: over ? (mine ? "won" : "mated") : mine ? "alive" : "critical",
    };
  }
  const win = expectedScore(score, null) * 100;
  return { win, pawns: score / 100, mate: null, state: win <= LIFE_CRITICAL ? "critical" : "alive" };
}

export type LifeEffectKind = "hurt" | "heal" | "mated" | "won";

export type LifeEffect = {
  kind: LifeEffectKind;
  /** Floating text: pawns lost or gained (« −1,50 »), or « Mate in 3 »; absent for the mate. */
  text: string | null;
  /** Signed gap in pawns behind the text; null for a mate or when it is unknown. */
  pawns?: number | null;
  /** The game was already decided before the move and stays so after (same extreme of the win chance): the gap in pawns no longer makes sense to display. */
  settled?: boolean;
  /** Instant when the effect was born: an already old effect is not replayed when the component is remounted. */
  at: number;
};

/** Signed gap in pawns, in the evaluation bar's format (« -1.50 », « +0.40 »). */
export function formatPawns(pawns: number, signed = true): string {
  const text = Math.abs(pawns).toFixed(2);
  return `${pawns < 0 ? "-" : signed ? "+" : ""}${text}`;
}

/** Below this gap (in pawns), the variation is too thin to be displayed next to the move's comment; a mate always is. */
export const DELTA_MIN_PAWNS = 0.5;

/** Variation badge of the commented move: « −1,50 » (followed player's loss, `hurt`), « +1,50 » (gain, `heal`) or « Mate in 2 ». */
export type MoveDelta = { kind: "hurt" | "heal"; text: string };

/** Badge to display for a move's effect, or null (no loss or gain, gap too thin, mate won or suffered). */
export function moveDelta(effect: LifeEffect | null): MoveDelta | null {
  if (!effect?.text || effect.settled || (effect.kind !== "hurt" && effect.kind !== "heal")) return null;
  if (typeof effect.pawns === "number" && Math.abs(effect.pawns) < DELTA_MIN_PAWNS) return null;
  return { kind: effect.kind, text: effect.text };
}

/**
 * Galahad's reaction to the move leading from `before` to `after`. `mine`: the followed player played this move.
 * Only a mistake by the player hurts him, only an opponent's mistake cheers him up;
 * the rest (correct moves, best moves, theory, forced moves) does nothing. `mateText`: « Mate in N » wording.
 */
export function lifeEffect(before: GalahadLife, after: GalahadLife, mine: boolean, mateText: (moves: number) => string, now = Date.now()): LifeEffect | null {
  if (after.state === "mated") return { kind: "mated", text: null, at: now };
  if (after.state === "won") return { kind: "won", text: null, at: now };
  const swing = after.win - before.win;
  const nearEdge = (life: GalahadLife) => life.win < LIFE_CRITICAL || life.win > 100 - LIFE_CRITICAL;
  const settled = (before.win < LIFE_SETTLED && after.win < LIFE_SETTLED) || (before.win > 100 - LIFE_SETTLED && after.win > 100 - LIFE_SETTLED);
  const pawnSwing = before.pawns !== null && after.pawns !== null ? after.pawns - before.pawns : null;
  const edgePawns = nearEdge(before) || nearEdge(after) ? pawnSwing : null;
  const lost = swing <= -LIFE_EFFECT_THRESHOLD || (edgePawns !== null && edgePawns <= -LIFE_EDGE_PAWNS);
  const gained = swing >= LIFE_EFFECT_THRESHOLD || (edgePawns !== null && edgePawns >= LIFE_EDGE_PAWNS);
  // A mate looming against the player is spelled out (« Mate in 2 »).
  const mateAgainst = after.mate?.by === "opponent" && before.mate?.by !== "opponent";
  if (mine && (lost || mateAgainst)) return { kind: "hurt", text: mateAgainst ? mateText(after.mate!.in) : pawnSwing === null ? null : formatPawns(pawnSwing), pawns: mateAgainst ? null : pawnSwing, settled: !mateAgainst && settled, at: now };
  if (!mine && gained) return { kind: "heal", text: pawnSwing === null ? null : formatPawns(pawnSwing), pawns: pawnSwing, settled, at: now };
  return null;
}
