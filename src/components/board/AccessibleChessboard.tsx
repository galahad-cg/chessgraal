import { Chessboard, type ChessboardOptions } from "react-chessboard";
import SquareKeys from "./SquareKeys";

/** Every board of the app: the drawn one and its keyboard squares. `onKeySquare` replaces the click for Enter. */
export default function AccessibleChessboard({ options, onKeySquare }: { options: ChessboardOptions; onKeySquare?: (square: string) => void }) {
  return <>
    <Chessboard options={options} />
    <SquareKeys options={options} onSquare={onKeySquare} />
  </>;
}
