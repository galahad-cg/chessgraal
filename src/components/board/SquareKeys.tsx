import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Chess, type Square } from "chess.js";
import type { ChessboardOptions } from "react-chessboard";
import { L } from "../../lib/hints/core";
import { tr } from "../../i18n";
import "./SquareKeys.css";

const FILES = "abcdefgh";

/** Square → FEN letter of the piece standing on it. Reads the placement only: an edited position may be illegal. */
function placement(fen: string): Map<string, string> {
  const pieces = new Map<string, string>();
  fen.split(" ")[0].split("/").forEach((row, rowIndex) => {
    let file = 0;
    for (const char of row) {
      if (/\d/.test(char)) file += Number(char);
      else pieces.set(`${FILES[file++]}${8 - rowIndex}`, char);
    }
  });
  return pieces;
}

const pieceName = (letter: string) => `${tr(`piece.${letter.toUpperCase()}` as "piece.P")}, ${tr(letter === letter.toUpperCase() ? "position.sideWhite" : "position.sideBlack")}`;
const squareName = (square: string, letter: string | undefined) => `${square}, ${letter ? pieceName(letter) : L("vide", "empty")}`;

function legalTargets(fen: string, square: string): string[] {
  try {
    return [...new Set(new Chess(fen).moves({ square: square as Square, verbose: true }).map((move) => move.to as string))];
  } catch {
    return [];
  }
}

type Props = {
  /** The options of the board it covers: its position, its side and what a click on a square does. */
  options: ChessboardOptions;
  /** What Enter does on a square where the screen's click is not enough (moves entered as arrows). */
  onSquare?: (square: string) => void;
};

/**
 * The board for the keyboard and screen readers: 64 named squares laid over the drawn board (RGAA / WCAG 2.1.1, 1.1.1).
 * One tab stop, arrows to move, Enter or Space to do what a click does, so a move is entered in two Enter.
 * The pointer goes through it, and the drawn board is hidden from assistive technology.
 */
export default function SquareKeys({ options, onSquare }: Props) {
  const fen = typeof options.position === "string" ? options.position : "";
  const flipped = options.boardOrientation === "black";
  const pieces = placement(fen);
  const grid = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(flipped ? "e7" : "e2");
  const [message, setMessage] = useState("");

  // The library makes every piece a tab stop without a name: the named squares replace them.
  useLayoutEffect(() => {
    const board = document.getElementById(`${options.id}-board`);
    if (!board) return;
    const silence = () => {
      board.setAttribute("aria-hidden", "true");
      board.querySelectorAll('[tabindex="0"]').forEach((element) => element.setAttribute("tabindex", "-1"));
    };
    silence();
    const observer = new MutationObserver(silence);
    observer.observe(board, { childList: true, subtree: true, attributes: true, attributeFilter: ["tabindex"] });
    return () => observer.disconnect();
  });

  // A move played while the player is on the board (theirs or the reply) is read out.
  const previous = useRef(fen);
  useEffect(() => {
    const before = placement(previous.current);
    previous.current = fen;
    if (!grid.current?.contains(document.activeElement)) return;
    const arrived = [...placement(fen)].filter(([square, letter]) => before.get(square) !== letter);
    if (arrived.length > 0 && arrived.length <= 2) setMessage(arrived.map(([square, letter]) => squareName(square, letter)).join(" ; "));
  }, [fen]);

  const files = flipped ? [...FILES].reverse() : [...FILES];
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];

  function press(square: string) {
    const letter = pieces.get(square);
    const targets = letter ? legalTargets(fen, square) : [];
    if (letter && targets.length > 0) setMessage(L(`${squareName(square, letter)} : choisi. Coups possibles : ${targets.join(", ")}.`, `${squareName(square, letter)}: selected. Possible moves: ${targets.join(", ")}.`));
    if (onSquare) onSquare(square);
    else options.onSquareClick?.({ square, piece: letter ? { pieceType: `${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}` } : null });
  }

  function onKeyDown(event: KeyboardEvent) {
    // The screen's own shortcuts (arrows to browse the moves, Enter) stay quiet while the board is being used.
    if (event.key === "Enter" || event.key === " ") return event.stopPropagation();
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const column = Math.min(7, Math.max(0, files.indexOf(cursor[0]) + step[0]));
    const row = Math.min(7, Math.max(0, ranks.indexOf(Number(cursor[1])) + step[1]));
    const next = `${files[column]}${ranks[row]}`;
    setCursor(next);
    grid.current?.querySelector<HTMLElement>(`[data-key-square="${next}"]`)?.focus();
  }

  return <>
    <div ref={grid} className="square-keys" role="grid" aria-label={L("Échiquier : flèches pour parcourir les cases, Entrée pour choisir", "Chessboard: arrows to move between squares, Enter to select")} onKeyDown={onKeyDown}>
      {ranks.map((rank) => <div key={rank} role="row">
        {files.map((file) => {
          const square = `${file}${rank}`;
          return <button key={square} type="button" role="gridcell" data-key-square={square} tabIndex={square === cursor ? 0 : -1} aria-label={squareName(square, pieces.get(square))} onFocus={() => setCursor(square)} onClick={() => press(square)} />;
        })}
      </div>)}
    </div>
    <span className="sr-only" role="status">{message}</span>
  </>;
}
