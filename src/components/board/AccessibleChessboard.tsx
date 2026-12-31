import { Chessboard, ChessboardProvider, type ChessboardOptions } from "react-chessboard";
import DrawnArrows, { HIDDEN_LIBRARY_ARROWS } from "./DrawnArrows";
import SquareKeys from "./SquareKeys";

/** Every board of the app: the drawn one, the arrows drawn on it and its keyboard squares. `onKeySquare` replaces the click for Enter. */
export default function AccessibleChessboard({ options, onKeySquare }: { options: ChessboardOptions; onKeySquare?: (square: string) => void }) {
  return <>
    <ChessboardProvider options={{ ...options, arrowOptions: HIDDEN_LIBRARY_ARROWS }}>
      <Chessboard options={options} />
      <DrawnArrows fen={options.position} />
    </ChessboardProvider>
    <SquareKeys options={options} onSquare={onKeySquare} />
  </>;
}
