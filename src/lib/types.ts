export type MoveClass =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder";

/** Displayed class: the severity classes plus “Missed” (opportunity let go after an opposing mistake) and “Theory” (known opening move); never stored in `classification`. */
export type DisplayClass = MoveClass | "miss" | "book";

export type TacticalMotifType =
  | "hanging-piece"
  | "fork"
  | "pin"
  | "discovered-check"
  | "skewer"
  | "discovered-attack"
  | "trapped-piece"
  | "overload"
  | "deflection"
  | "removal"
  | "double-check"
  | "back-rank-mate"
  | "back-rank-threat"
  | "missed-mate";

export type TacticalMotif = {
  type: TacticalMotifType;
  label: string;
  description: string;
};

export type EngineEval = {
  /**
   * Score from the point of view of the side to move.
   * For a mate position, this value is a numerical
   * approximation meant to allow comparisons.
   */
  scoreCp: number;

  /** Distance to mate according to the engine, or null if no mate is announced. */
  mate: number | null;

  /** Main line in UCI moves. */
  pv: string[];

  /** Depth actually announced by the engine. */
  depth: number;
};

export type ReviewMove = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;

  /** Score before the move, from the point of view of the side playing. */
  evalBefore: number;

  /** Distance to mate announced before the move, from the point of view of the side to move. */
  evalBeforeMate?: number | null;

  /** Score after the move, brought back to the point of view of the side playing. */
  evalAfterForMover: number;

  /** Distance to mate announced after the move, from the engine's point of view (opponent to move). */
  evalAfterMate?: number | null;

  /**
   * Estimated evaluation loss.
   * When a mate score is involved, this value is not
   * necessarily a real difference in centipawns.
   */
  cpLoss: number;

  classification: MoveClass;

  /** Best UCI move suggested for the position before the move played. */
  bestUci?: string;

  /** Best move converted to SAN algebraic notation. */
  bestSan?: string;

  /** Opponent's best reply after a mistake or blunder (absent from old analyses). */
  refutationUci?: string;
  refutationSan?: string;

  /** Engine line that follows this reply, to name the tactic offered (absent from old analyses). */
  refutationPv?: string[];

  /** The deeper second pass overturned the verdict of the fast pass: `from` is the fast pass's verdict (absent otherwise). */
  deepened?: { from: MoveClass };

  /** Inaccuracy or mistake made right after an opposing mistake: the opportunity was not seized (absent from old analyses). */
  missed?: boolean;

  /** Engine's main line before the move played. */
  pv: string[];

  /** Tactical motifs detected for this move. */
  tacticalMotifs: TacticalMotif[];

  /** Present when the exercise comes from the problem bank (and not from a game mistake): `setupUci` is the opposing move already played. */
  puzzle?: { id: string; rating: number; theme: import("./tacticThemes").TacticThemeId; setupUci: string };

  /** Present when the exercise is a fundamental endgame (`lib/endgames`): the side to move must win or hold the draw, as judged by the engine. */
  endgame?: { id: string; family: "pions" | "tours" | "pieces" | "mineures"; goal: "win" | "draw"; level: 1 | 2 | 3; title: string; idea: string };

  /** Present when the exercise is a position of your repertoire (`lib/repertoire`): `pv` is the expected line, played without an engine. `setupUci` is the last opposing move. */
  repertoire?: { id: string; color: "w" | "b"; opening: string | null; setupUci: string | null; level: 1 | 2 | 3; note: string | null; fix: { played: string; lossCp: number } | null };
};

export type ParsedGame = {
  headers: Record<string, string>;

  moves: Array<{
    san: string;
    uci: string;
    color: "w" | "b";
    fenBefore: string;
    fenAfter: string;
    moveNumber: number;
  }>;

  /** Positions in game order: starting position then after each move. */
  positions: string[];
};

export type ReviewResult = {
  game: ParsedGame;
  moves: ReviewMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  /** Stockfish depth requested for the analysis; absent from old analyses. */
  depth?: number;
  /** Second pass on the heaviest mistakes: depth reached and number of moves re-examined (absent when it did not run). */
  deepPass?: { depth: number; moves: number };

  /** Evaluations of all the positions, converted to White's point of view. */
  evaluationsWhitePov: number[];
};