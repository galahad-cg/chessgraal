/** Types and thresholds of the personal diagnosis (see `diagnostic.ts`). */
import type { ReviewMove, ReviewResult, TacticalMotifType } from "./types";
import type { GamePhase } from "./phases";

/* ------------------------------------------------------------------ constantes */

/** Minimum number of analysed games before drawing conclusions. */
export const MIN_GAMES_FOR_DIAGNOSIS = 5;
/** A weakness is « recurring » from this number of occurrences, spread over at least two games. */
export const RECURRENT_MIN_OCCURRENCES = 3;
export const RECURRENT_MIN_GAMES = 2;
/** Maximum number of priorities displayed. */
export const MAX_PRIORITIES = 3;
/** A phase is compared only with at least this number of aggregated moves. */
export const PHASE_MIN_MOVES = 10;
/** Accuracy gap (points) between the phase and all the moves to speak of a fragile phase. */
export const PHASE_MIN_GAP = 10;
/** Expected-score thresholds (0..1) for « advantage thrown away » and « winning position reached ». */
export const ADVANTAGE_BEFORE = 0.7;
export const ADVANTAGE_AFTER = 0.55;
export const WINNING_EXPECTED = 0.8;
/** Minimum share of « new » moves for a weakness not to be a mere repetition of another. */
export const MIN_NOVEL_SHARE = 0.4;


/* ------------------------------------------------------------------ types */

export type AnalysisInput = { gameId: string; createdAt: string; review: ReviewResult };
export type GameInput = { id: string; date?: string; white: string; black: string; result?: string };

export type GameResult = "win" | "draw" | "loss" | "unknown";
export type PlayerMove = { move: ReviewMove; phase: GamePhase };

export type PlayerGameSample = {
  gameId: string;
  label: string;
  color: "w" | "b";
  result: GameResult;
  /** Date of the game from the PGN header, or null. */
  playedAt: number | null;
  /** Date the analysis was saved. */
  analyzedAt: number;
  /** `playedAt` if known, otherwise `analyzedAt`: used to order the games. */
  timestamp: number;
  moves: PlayerMove[];
  /** Opening family deduced from the PGN headers (Opening, or Chess.com's ECOUrl), or null. */
  opening?: string | null;
};

export type WeaknessId = "safety" | "missed-mate" | "calculation" | "conversion" | "opening" | "endgame";

export type WeaknessExample = {
  gameId: string;
  gameLabel: string;
  move: ReviewMove;
  note: string;
};

export type Weakness = {
  id: WeaknessId;
  /** 0 = P0 tactical safety, 1 = P1 calculation, 3 = P3 positional principles (numbering of the specification). */
  tier: 0 | 1 | 3;
  tierLabel: string;
  title: string;
  summary: string;
  status: "recurrent" | "watch";
  occurrences: number;
  games: number;
  perGame: number;
  examples: WeaknessExample[];
  /** Practical rule to remember (general advice, not deduced from the games). */
  rule: string;
  /** Way to work on this weakness in the application. */
  drill: string;
};

export type PhaseStat = { phase: GamePhase; label: string; moves: number; errors: number; accuracy: number | null };

export type WindowStats = { games: number; severePerGame: number; blundersPerGame: number; accuracy: number };
export type Trend = {
  windowSize: number;
  recent: WindowStats;
  previous: WindowStats;
  direction: "better" | "stable" | "worse";
};

export type TacticStrength = { type: TacticalMotifType; label: string; count: number; games: number };

export type Diagnosis = {
  playerName: string;
  status: "no-data" | "insufficient" | "ok";
  analyzedGames: number;
  analyzedMoves: number;
  accuracy: number | null;
  blundersPerGame: number;
  mistakesPerGame: number;
  inaccuraciesPerGame: number;
  weaknesses: Weakness[];
  phases: PhaseStat[];
  conversion: { reached: number; converted: number; unknownResult: number };
  gamesWithoutBlunder: number;
  /** Tactical motifs spotted in the player's good moves (indicative strengths, never weaknesses). */
  strengths: TacticStrength[];
  trend: Trend | null;
  /** Data-collection protocol, proposed when the data is insufficient. */
  protocol: string[];
};
