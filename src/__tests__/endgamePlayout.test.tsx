import { fireEvent, render, screen } from "@testing-library/react";
import ExercisePanel from "../components/training/ExercisePanel";
import { recordEndgameAttempt } from "../lib/endgames";
import type { EngineEval, ReviewMove } from "../lib/types";

// Successive evaluations returned by the fake engine: reference, then the position after the attempted move.
const engineResults: EngineEval[] = [];

vi.mock("../lib/stockfish", () => ({
  StockfishEngine: class {
    async evaluate(): Promise<EngineEval> {
      const next = engineResults.shift();
      if (!next) throw new Error("évaluation non prévue");
      return next;
    }
    terminate() {}
    cancel() {}
  },
}));
vi.mock("../lib/endgames", async (original) => ({ ...(await original<typeof import("../lib/endgames")>()), recordEndgameAttempt: vi.fn() }));

// Simplified board: one clickable square per coordinate used.
vi.mock("react-chessboard", () => ({
  defaultPieces: {},
  defaultArrowOptions: { color: "#ffaa00" },
  useChessboardContext: () => ({ internalArrows: [], newArrowStartSquare: null, newArrowOverSquare: null, boardOrientation: "white" }),
  ChessboardProvider: ({ children }: { children: import("react").ReactNode }) => children,
  Chessboard: ({ options }: { options: { onSquareClick?: (arg: { square: string }) => void } }) => (
    <div>
      {["a1", "a7", "g7", "f6", "g6", "h8", "g8"].map((square) => (
        <button key={square} type="button" data-testid={`sq-${square}`} onClick={() => options.onSquareClick?.({ square })}>{square}</button>
      ))}
    </div>
  ),
}));

// White: Kf6, Qa1; Black: Kh8. Qa7 leaves Black only Kg8, then Qg7 mates.
const FEN = "7k/8/5K2/8/8/8/8/Q7 w - - 0 1";
const mate = (mate: number, pv: string[]): EngineEval => ({ scoreCp: mate > 0 ? 100000 : -100000, mate, pv, depth: 12 }) as EngineEval;

const endgame = {
  ply: 1, moveNumber: 1, color: "w", san: "Qa7", uci: "endgame-test", fenBefore: FEN, fenAfter: FEN,
  evalBefore: 1500, evalBeforeMate: null, evalAfterForMover: 0, cpLoss: 0, classification: "blunder",
  bestUci: "a1a7", bestSan: "Qa7", pv: ["a1a7", "h8g8", "a7g7"], tacticalMotifs: [],
  endgame: { id: "test", family: "pieces", goal: "win", level: "facile", title: "Dame contre roi", idea: "" },
} as unknown as ReviewMove;

function play(from: string, to: string) {
  fireEvent.click(screen.getByTestId(`sq-${from}`));
  fireEvent.click(screen.getByTestId(`sq-${to}`));
}

describe("finale jouée jusqu'au bout", () => {
  beforeAll(() => { Element.prototype.scrollTo = () => {}; });
  beforeEach(() => {
    engineResults.length = 0;
    vi.mocked(recordEndgameAttempt).mockClear();
  });

  it("Stockfish défend, puis le mat termine la finale : une seule réussite, sans “Continuer”", async () => {
    engineResults.push(mate(2, ["a1a7", "h8g8", "a7g7"]), mate(-1, ["h8g8", "a7g7"]));
    render(<ExercisePanel move={endgame} onClose={vi.fn()} />);
    play("a1", "a7");
    expect(await screen.findByText(/^L’adversaire a répondu Rg8\. Dame contre roi seul : repousse le roi vers un bord/, {}, { timeout: 2000 })).toBeInTheDocument();
    expect(recordEndgameAttempt).not.toHaveBeenCalled();
    play("a7", "g7");
    expect(await screen.findByText(/Échec et mat : la finale est gagnée jusqu’au bout\./)).toBeInTheDocument();
    expect(recordEndgameAttempt).toHaveBeenCalledTimes(1);
    expect(vi.mocked(recordEndgameAttempt).mock.calls[0][1]).toMatchObject({ ok: true });
    expect(screen.queryByRole("button", { name: /Continuer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Conclure/ })).toBeNull();
  });

  it("après le premier coup, un coup qui garde la victoire est accepté même s'il allonge le mat", async () => {
    engineResults.push(mate(2, ["a1a7", "h8g8", "a7g7"]), mate(-1, ["h8g8", "a7g7"]));
    render(<ExercisePanel move={endgame} onClose={vi.fn()} />);
    play("a1", "a7");
    await screen.findByText(/L’adversaire a répondu Rg8/, {}, { timeout: 2000 });
    // Kg6 instead of the mate in one: still winning (mated in 2), so the endgame goes on with Black's best defence.
    engineResults.push(mate(1, ["a7g7"]), mate(-2, ["g8f8", "a7f7"]));
    play("f6", "g6");
    expect(await screen.findByText(/^L’adversaire a répondu Rf8\.$/, {}, { timeout: 2000 })).toBeInTheDocument();
    // The plan was said with the first reply: nothing changed on the board, it is not repeated.
    expect(recordEndgameAttempt).not.toHaveBeenCalled();
  });

  it("le premier indice rappelle le plan de la finale", async () => {
    render(<ExercisePanel move={endgame} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Indice/ }));
    expect(await screen.findByText(/^Dame contre roi seul : repousse le roi vers un bord/)).toBeInTheDocument();
  });
});
