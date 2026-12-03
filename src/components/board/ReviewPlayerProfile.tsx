import { L } from "../../lib/hints/core";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { useSettings } from "../../hooks/useSettings";
import { CAPTURED_PIECE_ORDER, type CapturedPieceType, type CapturedPiecesByColor } from "../../lib/captured";

/*
 * Player banners of the board (name, rating, captured pieces, clock). This module is shared by the Review
 * (ReviewView) and by the training board, so that both boards have exactly the same presentation.
 */


const CAPTURED_PIECE_VALUES: Record<CapturedPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};
const CAPTURED_PIECE_NAMES: Record<CapturedPieceType, [string, string]> = {
  p: ["pion", "pawn"],
  n: ["cavalier", "knight"],
  b: ["fou", "bishop"],
  r: ["tour", "rook"],
  q: ["dame", "queen"],
};

function CapturedMaterial({
  playerName,
  playerColor,
  captured,
}: {
  playerName: string;
  playerColor: "w" | "b";
  captured: CapturedPiecesByColor;
}) {
  const opponentColor = playerColor === "w" ? "b" : "w";
  // Thumbnails: the board's pieces (theme chosen in the settings), in the opposing colour.
  const themePieces = boardPiecesForTheme(useSettings().pieceTheme);
  const pieces = captured[playerColor].slice().sort(
    (first, second) =>
      CAPTURED_PIECE_ORDER.indexOf(first) - CAPTURED_PIECE_ORDER.indexOf(second),
  );
  const materialDifference =
    captured[playerColor].reduce((total, piece) => total + CAPTURED_PIECE_VALUES[piece], 0) -
    captured[opponentColor].reduce((total, piece) => total + CAPTURED_PIECE_VALUES[piece], 0);
  if (pieces.length === 0) return null;

  const pieceSummary = CAPTURED_PIECE_ORDER
    .map((piece) => {
      const count = pieces.filter((capturedPiece) => capturedPiece === piece).length;
      return count ? `${count} ${L(CAPTURED_PIECE_NAMES[piece][0], CAPTURED_PIECE_NAMES[piece][1])}${count > 1 ? "s" : ""}` : null;
    })
    .filter(Boolean)
    .join(", ");
  const pieceStacks = CAPTURED_PIECE_ORDER
    .map((piece) => ({
      piece,
      count: pieces.filter((capturedPiece) => capturedPiece === piece).length,
    }))
    .filter((stack) => stack.count > 0);
  const advantageLabel = materialDifference > 0
    ? L(` Avantage matériel : +${materialDifference}.`, ` Material advantage: +${materialDifference}.`)
    : "";

  return (
    <span
      className="review-player-material"
      data-player-color={playerColor}
      aria-label={L(`${playerName} a capturé : ${pieceSummary}.${advantageLabel}`, `${playerName} has captured: ${pieceSummary}.${advantageLabel}`)}
      title={L(`${playerName} a capturé : ${pieceSummary}.${advantageLabel}`, `${playerName} has captured: ${pieceSummary}.${advantageLabel}`)}
    >
      <span className="review-material-stacks">
        {pieceStacks.map(({ piece, count }) => (
          <span className="review-material-stack" data-count={count} aria-hidden="true" key={piece}>
            {Array.from({ length: count }, (_, index) => (
              <span className="review-material-piece" key={`${piece}-${index}`}>
                {themePieces[`${opponentColor}${piece.toUpperCase()}`]?.()}
              </span>
            ))}
          </span>
        ))}
      </span>
      {materialDifference > 0 && (
        <strong className="review-material-advantage" aria-hidden="true">
          +{materialDifference}
        </strong>
      )}
    </span>
  );
}

export function ReviewPlayerProfile({
  name,
  rating,
  color,
  captured,
  clock,
  clockNote,
}: {
  name: string;
  rating?: string;
  color: "w" | "b";
  captured: CapturedPiecesByColor;
  /** Formatted remaining time (read from the PGN). */
  clock?: string | null;
  /** Explanation shown as a tooltip when the time is unavailable. */
  clockNote?: string;
}) {
  const playerRating = rating && /^\d{1,4}$/.test(rating) ? rating : null;

  return (
    <div className="review-player-profile">
      <div className="review-player-details">
        <div className="review-player-name-line">
          <strong>{name}</strong>
          {playerRating && <span className="review-player-rating">({playerRating})</span>}
        </div>
        <CapturedMaterial
          playerName={name}
          playerColor={color}
          captured={captured}
        />
      </div>
      {clock && <span className={`review-player-clock${clockNote ? " is-missing" : ""}`} title={clockNote ?? "Temps restant"} aria-label={clockNote ?? `Temps restant : ${clock}`}>{clock}</span>}
    </div>
  );
}
