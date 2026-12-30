import { useMemo, type AnimationEvent, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { useSettings } from "../../hooks/useSettings";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { cardPosition } from "../../lib/cardPosition";
import { L } from "../../lib/hints/core";
import { TIMED_DURATION_MS, TIMED_MAX_ERRORS } from "../../lib/puzzleModes";
import { PUZZLE_SESSION_SIZE } from "../../lib/puzzles";
import type { ReviewMove } from "../../lib/types";
import type { useDailyPuzzle } from "./useDailyPuzzle";

/**
 * Cards that open a session: a picture, a title, a line of facts. Only for entry points, the buttons of an exercise stay buttons.
 * Styles: `.play-card` in `styles/views/lazy.css`.
 */
export function PlayCards({ children }: { children: ReactNode }) {
  return <div className="play-cards"><div className="play-cards-grid">{children}</div></div>;
}

type CardProps = {
  title: string;
  details: ReactNode;
  picture: ReactNode;
  /** Main card of the screen: full width, with its call to action. */
  action?: string;
  state?: "solved" | "failed";
  /** The success is played on the card, once. */
  playing?: boolean;
  onPlayed?: () => void;
  disabled?: boolean;
  onStart: () => void;
};

export function PlayCard({ title, details, picture, action, state, playing, onPlayed, disabled, onStart }: CardProps) {
  // The glint is the last step of the success.
  const ended = (event: AnimationEvent) => { if (event.animationName === "play-card-glint") onPlayed?.(); };
  return <button type="button" className={`play-card${action ? " is-main" : ""}`} data-state={state} data-playing={playing || undefined} disabled={disabled} onClick={onStart} onAnimationEnd={ended}>
    <span className="play-card-art" aria-hidden="true">
      <span className="play-card-picture">{picture}{playing && <span className="play-card-glint" />}</span>
      {state === "solved" && <span className="play-card-seal"><Check size={28} strokeWidth={3.2} /></span>}
    </span>
    <span className="play-card-text">
      <span className="play-card-title">{title}</span>{" "}
      <span className="play-card-details">{details}</span>{" "}
      {action && <span className="play-card-action">{action}<ArrowRight size={15} strokeWidth={2.4} aria-hidden="true" /></span>}
    </span>
  </button>;
}

function usePieces() {
  return boardPiecesForTheme(useSettings().pieceTheme);
}

/** Rook, knight and bishop of the chosen set, standing on a board. */
function PiecesPicture() {
  const pieces = usePieces();
  return <><span className="play-card-floor" />{["bR", "bB", "wN"].map((piece) => <span key={piece} className="play-card-piece">{pieces[piece]?.()}</span>)}</>;
}

const square = (col: number, row: number) => ({ "--col": col, "--row": row }) as CSSProperties;

/** Position of the day; `solution`: its first move, shown once solved. */
function PositionPicture({ fen, solution }: { fen: string | null; solution?: string }) {
  const pieces = usePieces();
  const position = useMemo(() => fen ? cardPosition(fen, solution) : null, [fen, solution]);
  const move = position?.move;
  return <span className="play-card-board" data-top-left={position?.topLeftLight === false ? "dark" : "light"} style={{ "--focus": position?.focus ?? 0 } as CSSProperties}>
    {move && <><span className="play-card-square is-from" style={square(move.col + move.fromCol, move.row + move.fromRow)} /><span className="play-card-square is-to" style={square(move.col, move.row)} /></>}
    {position?.pieces.map(({ square: name, piece, col, row }) => <span key={name} className={`play-card-square${move?.square === name ? " is-moved" : ""}`}
      style={{ ...square(col, row), ...(move?.square === name ? { "--from-col": move.fromCol, "--from-row": move.fromRow } : {}) } as CSSProperties}>{pieces[piece]?.()}</span>)}
  </span>;
}

function StopwatchPicture() {
  return <svg className="play-card-clock" viewBox="0 0 120 120">
    <rect className="is-rim" x="52" y="3" width="16" height="13" rx="3" /><path className="is-line" d="M99 21l8 8" strokeWidth="7" />
    <circle className="is-face" cx="60" cy="66" r="48" /><circle className="is-line" cx="60" cy="66" r="44" strokeWidth="4" />
    <path className="is-time" d="M60 66V32A34 34 0 0 1 81 93Z" />
    <path className="is-line" d="M60 28v7M60 97v7M22 66h7M91 66h7" strokeWidth="3.5" />
    <path className="is-hand" d="M60 72V36" /><circle className="is-hub" cx="60" cy="66" r="5.5" />
  </svg>;
}

/** Random session of puzzles, or the paused one (`paused`: “4/10”). */
export function PuzzleSessionCard({ paused, disabled, onStart }: { paused?: string; disabled?: boolean; onStart: () => void }) {
  return <PlayCard title={L("Problèmes", "Puzzles")} picture={<PiecesPicture />} disabled={disabled} onStart={onStart}
    details={paused ? `${L("Séance en pause", "Paused session")} · ${paused}` : L(`${PUZZLE_SESSION_SIZE} exercices, thèmes mélangés`, `${PUZZLE_SESSION_SIZE} exercises, mixed themes`)}
    action={paused ? L("Reprendre", "Resume") : L("Commencer", "Start")} />;
}

/**
 * Problem of the day. It never names the theme nor points at the move. `success`: just solved, “waiting” while a window covers the card
 * (it still looks unsolved), then “playing”.
 */
export function DailyPuzzleCard({ daily, busy, success, onPlayed, onLaunch }: {
  daily: ReturnType<typeof useDailyPuzzle>; busy: boolean; success?: "waiting" | "playing"; onPlayed: () => void; onLaunch: (move: ReviewMove) => void;
}) {
  const { move, rating, streak } = daily;
  const status = success === "waiting" ? "todo" : daily.status;
  const days = streak > 0 && <span>{L(`série de ${streak} jour${streak > 1 ? "s" : ""}`, `${streak}-day streak`)}</span>;
  return <PlayCard title={L("Problème du jour", "Daily puzzle")} state={status === "todo" ? undefined : status} playing={success === "playing"} onPlayed={onPlayed}
    picture={<PositionPicture fen={move?.fenBefore ?? null} solution={status === "solved" ? move?.bestUci ?? undefined : undefined} />}
    details={status === "failed" ? <span><RotateCcw size={13} aria-hidden="true" />{L("Raté, il reviendra en révision", "Missed, it will come back for review")}</span>
      : <><span>{status === "solved" ? <><Check size={15} strokeWidth={2.6} aria-hidden="true" />{L("Réussi", "Solved")}</> : rating ? L(`Niveau ${rating}`, `Level ${rating}`) : "…"}</span>{" "}{days}</>}
    disabled={!move || busy} onStart={() => move && onLaunch(move)} />;
}

/** Time trial (puzzle rush). */
export function PuzzleRushCard({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  return <PlayCard title={L("Contre la montre", "Puzzle rush")} picture={<StopwatchPicture />} disabled={busy} onStart={onStart}
    details={L(`${TIMED_DURATION_MS / 60_000} minutes, ${TIMED_MAX_ERRORS} erreurs permises`, `${TIMED_DURATION_MS / 60_000} minutes, ${TIMED_MAX_ERRORS} mistakes allowed`)} />;
}
