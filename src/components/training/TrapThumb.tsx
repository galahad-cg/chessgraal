import { GameThumb } from "../board/GameThumb";
import type { Trap } from "../../lib/traps";

/** The trap once set, just before the opponent's mistake: the position to recognise in a game. Never the end of the line, which would give the answer away. Seen from the side that sets it. */
export default function TrapThumb({ trap }: { trap: Trap }) {
  return <GameThumb id={`trap:${trap.id}`} pgn={trap.moves.slice(0, trap.mistakePly).join(" ")} flipped={trap.side === "b"} />;
}
