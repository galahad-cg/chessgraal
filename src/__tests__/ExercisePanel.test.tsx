import { refutationQuestion } from "../lib/hints/refutation";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ExercisePanel from "../components/training/ExercisePanel";
import { recordPracticeAttempt } from "../lib/trainingQueue";
import { recordAdaptiveAttempt } from "../lib/adaptiveStore";
import { THREAT_READING_KEY, loadThreatReading } from "../lib/threatReading";
import type { EngineEval, ReviewMove } from "../lib/types";

// The question about the opponent sometimes hides the real move (draw): the tests always want it drawn.
beforeEach(() => { vi.spyOn(Math, "random").mockReturnValue(0.99); });
afterEach(() => vi.restoreAllMocks());

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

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

vi.mock("../lib/trainingQueue", () => ({ recordPracticeAttempt: vi.fn() }));
vi.mock("../lib/adaptiveStore", () => ({ recordAdaptiveAttempt: vi.fn(), loadAdaptive: vi.fn(() => ({ version: 1, entries: {}, log: [] })) }));

// Simplified board: one clickable square per coordinate, which relays `onSquareClick` and the held right click (arrow).
vi.mock("react-chessboard", () => ({
  defaultPieces: {},
  Chessboard: ({ options }: { options: { onSquareClick?: (arg: { square: string }) => void; onSquareMouseDown?: (arg: { square: string; piece: null }, event: unknown) => void; onSquareMouseUp?: (arg: { square: string; piece: null }, event: unknown) => void } }) => (
    <div>
      {["e2", "e4", "d4", "a2", "a3", "b4", "d1", "f3", "c3", "b7", "c6", "a1", "a7", "a8", "g8", "f6", "e8", "d7", "d5"].map((square) => (
        <button key={square} type="button" data-testid={`sq-${square}`} onClick={() => options.onSquareClick?.({ square })} onMouseDown={(event) => options.onSquareMouseDown?.({ square, piece: null }, event)} onMouseUp={(event) => options.onSquareMouseUp?.({ square, piece: null }, event)}>{square}</button>
      ))}
    </div>
  ),
}));

const evaluation = (scoreCp: number, pv: string[]): EngineEval => ({ scoreCp, mate: null, pv, depth: 12 }) as EngineEval;

const move = {
  ply: 1, moveNumber: 1, color: "w", san: "a3", uci: "a2a3", fenBefore: START, fenAfter: "",
  evalBefore: 30, evalAfterForMover: -200, cpLoss: 230, classification: "mistake",
  bestUci: "e2e4", bestSan: "e4", pv: ["e2e4", "e7e5"], tacticalMotifs: [],
} as unknown as ReviewMove;

/** “Tes échecs et tes prises ?”: neither Hint nor Retry while it is open. “Valider” is greyed out as long as no move is drawn: we draw a move first. */
/** Held right click from `from` to `to`: the arrow of the checks and captures. */
function drawArrow(from: string, to: string) {
  fireEvent.mouseDown(screen.getByTestId(`sq-${from}`), { button: 2 });
  fireEvent.mouseUp(screen.getByTestId(`sq-${to}`), { button: 2 });
}

/** “Vois-tu un signal tactique ?” comes first when it is asked: any answer moves on to the next step. */
function closeSignal() {
  const group = screen.queryByRole("group", { name: "Vois-tu un signal tactique ?" });
  if (group) fireEvent.click(within(group).getAllByRole("button")[0]);
}

function closeCandidates(from: string, to: string) {
  closeSignal();
  const done = screen.queryByRole("button", { name: "Valider" }) as HTMLButtonElement | null;
  if (!done) return;
  if (done.disabled) drawArrow(from, to);
  fireEvent.click(done);
}

function play(from: string, to: string) {
  // These paths play directly: the question about checks and captures is closed without an answer.
  closeCandidates(from, to);
  // “Que veut l'adversaire ?” blocks the way (neither click nor drag plays): we answer it first, at random (“?”).
  const other = screen.queryByRole("button", { name: "Autre réponse" });
  if (other) fireEvent.click(other);
  fireEvent.click(screen.getByTestId(`sq-${from}`));
  fireEvent.click(screen.getByTestId(`sq-${to}`));
}

/** Right move found alone: Galahad first asks “Quel est le thème tactique ?”; `pick` chooses the answer (the first by default). */
async function answerWhy(pick?: RegExp) {
  const group = await screen.findByRole("group", { name: "Quel est le thème tactique ?" });
  const buttons = within(group).getAllByRole("button");
  fireEvent.click(pick ? buttons.find((button) => pick.test(button.textContent ?? ""))! : buttons[0]);
}

/**
 * Clicks the button `find` returns as soon as it reaches the DOM: after the commit that draws it, before React runs its
 * deferred effects. `findByRole` then `click` only sometimes lands there, which made a test flaky.
 */
async function clickAsSoonAsShown(find: () => HTMLButtonElement | null | undefined, trigger: () => void) {
  const clicked = new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => {
      const button = find();
      if (!button) return;
      observer.disconnect();
      button.click();
      resolve();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  trigger();
  const react = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const inAct = react.IS_REACT_ACT_ENVIRONMENT;
  react.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await clicked;
    await new Promise((resolve) => setTimeout(resolve, 100));
  } finally {
    react.IS_REACT_ACT_ENVIRONMENT = inAct;
  }
}

function renderExercise(onAttemptRecorded = vi.fn()) {
  render(<ExercisePanel move={move} onClose={vi.fn()} onAttemptRecorded={onAttemptRecorded} />);
  return onAttemptRecorded;
}

describe("ExercisePanel : parcours d'un exercice", () => {
  beforeAll(() => {
    // jsdom does not implement scrollTo (coach history).
    Element.prototype.scrollTo = () => {};
  });

  beforeEach(() => {
    engineResults.length = 0;
  });

  it("accepte le meilleur coup et compte une tentative réussie", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    play("e2", "e4");
    expect(await screen.findByLabelText(/e4 est le meilleur coup/)).toBeInTheDocument();
    expect(onAttemptRecorded).toHaveBeenCalledTimes(1);
    expect(onAttemptRecorded).toHaveBeenCalledWith(true, true);
    expect(recordPracticeAttempt).toHaveBeenCalledWith(true, move);
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
    expect(vi.mocked(recordAdaptiveAttempt).mock.calls[0][2]).toMatchObject({ ok: true, solutionShown: false });
  });

  it("accepte un coup correct que Galahad ne sait pas expliquer", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(-10, ["e7e5"]));
    renderExercise();
    play("a2", "a3");
    expect(await screen.findByLabelText(/Coup acceptable : a3 reste à moins de/)).toBeInTheDocument();
    expect(screen.queryByText(/vérification moteur/)).not.toBeInTheDocument();
  });

  it("ne fête le cavalier que si son coup a quelque chose à montrer", async () => {
    // No more hook sentence in the bubble: the knight's reaction is read from the avatar's mood.
    const playKnight = async (fen: string, pv: string[]) => {
      const knightMove = { ...move, san: "Kf1", uci: "e1f1", fenBefore: fen, bestUci: "e2c3", bestSan: "Nc3", pv } as ReviewMove;
      engineResults.push(evaluation(100, pv), evaluation(-100, pv.slice(1)));
      const view = render(<ExercisePanel move={knightMove} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
      play("e2", "c3");
      if (await screen.findByRole("group", { name: "Quel est le thème tactique ?" }).catch(() => null)) await answerWhy();
      await screen.findByText((_, element) => element?.tagName === "P" && /Cc3\+? est le meilleur coup/.test(element.textContent ?? ""));
      const knight = Boolean(document.querySelector('.coach-avatar[data-mood="knight"]'));
      view.unmount();
      return knight;
    };
    expect(await playKnight("4k3/8/8/8/8/8/4N3/4K3 w - - 0 1", ["e2c3", "e8d7"])).toBe(false);
    expect(await playKnight("8/8/8/1k6/8/8/4N1K1/3r4 w - - 0 1", ["e2c3", "b5c4"])).toBe(true);
  });

  it("demande d'abord tes échecs et tes prises, puis dit ceux qui manquaient", async () => {
    // Rxd4 takes the queen, Ra8+ gives check: the solution is the check, no signal to find, Galahad asks for the forced moves before the move.
    const forcing = { ...move, san: "Kf1", uci: "e1f1", fenBefore: "4k3/8/8/8/3q4/8/8/R2RK3 w - - 0 1", bestUci: "a1a8", bestSan: "Ra8+", pv: ["a1a8"] } as ReviewMove;
    render(<ExercisePanel move={forcing} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    const done = await screen.findByRole("button", { name: "Valider" });
    drawArrow("a1", "a2");
    expect(await screen.findByText(/Ta2 n’est ni un échec ni une prise/)).toBeInTheDocument();
    drawArrow("a1", "a8");
    expect(await screen.findByText(/Vu : Ta8\+/)).toBeInTheDocument();
    fireEvent.click(done);
    expect(await screen.findByLabelText(/Il t’en manquait 1 : Txd4/)).toBeInTheDocument();
    // The arrows (drawn + forgotten) stay until the first tap on the board.
    const arrowCount = () => document.querySelectorAll(".best-moves-arrows").length;
    expect(arrowCount()).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId("sq-a1"));
    expect(arrowCount()).toBe(0);
  });

  it("tout tracé puis Valider : Galahad conclut et donne le trait", async () => {
    const forcing = { ...move, san: "Kf1", uci: "e1f1", fenBefore: "4k3/8/8/8/3q4/8/8/R2RK3 w - - 0 1", bestUci: "a1a8", bestSan: "Ra8+", pv: ["a1a8"] } as ReviewMove;
    render(<ExercisePanel move={forcing} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    const done = await screen.findByRole("button", { name: "Valider" });
    drawArrow("a1", "a8");
    drawArrow("d1", "d4");
    expect(await screen.findByText(/Vu : Txd4\./)).toBeInTheDocument();
    fireEvent.click(done);
    expect(await screen.findByLabelText(/Tu les as tous vus\. Trait aux Blancs\.$/)).toBeInTheDocument();
  });

  it("ne fait pas retracer en flèches ce que le signal tactique vient de montrer", () => {
    // The same position with Rxd4 as the solution: the hanging queen is the signal.
    const hanging = { ...move, san: "Kf1", uci: "e1f1", fenBefore: "4k3/8/8/8/3q4/8/8/R2RK3 w - - 0 1", bestUci: "d1d4", bestSan: "Rxd4", pv: ["d1d4"] } as ReviewMove;
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Vois-tu un signal tactique ?" })).toBeInTheDocument();
    closeSignal();
    expect(screen.queryByRole("button", { name: "Valider" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Trace les flèches/)).not.toBeInTheDocument();
  });

  it("donne un sujet aux raisons qui commencent par un verbe", async () => {
    const pv = ["b7c6", "d6c6"];
    const escape = { ...move, san: "h3", uci: "h2h3", fenBefore: "rr4k1/NQ1P1p2/3q3p/6p1/8/1P6/P5P1/7K w - - 0 1", bestUci: "b7c6", bestSan: "Qc6", pv } as ReviewMove;
    engineResults.push(evaluation(150, pv), evaluation(-150, pv.slice(1)));
    render(<ExercisePanel move={escape} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("b7", "c6");
    await answerWhy();
    // The reason names a glossary term (“s’écarter”): the paragraph then has no aria-label, its text is read.
    expect(await screen.findByText((_content, element) => element?.tagName === "P" && /^Dc6 est le meilleur coup\. Il met ta dame à l'abri de sa tour/.test(element.textContent ?? ""))).toBeInTheDocument();
  });

  it("accorde la fourchette au genre de la pièce", async () => {
    const fen = "4k3/1n6/8/8/8/8/4Q3/6K1 w - - 0 1";
    const fork = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "e2e4", bestSan: "Qe4+", pv: ["e2e4", "e8d7", "e4b7"] } as ReviewMove;
    engineResults.push(evaluation(900, fork.pv), evaluation(-900, ["e8d7", "e4b7"]));
    render(<ExercisePanel move={fork} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("e2", "e4");
    await answerWhy();
    expect(await screen.findByText((_, element) => element?.tagName === "P" && /La dame fait une fourchette : elle attaque son roi/.test(element.textContent ?? ""))).toBeInTheDocument();
  });

  it("pourquoi ça marche : demande le motif avant le message, puis le confirme", async () => {
    const fen = "4k3/1n6/8/8/8/8/4Q3/6K1 w - - 0 1";
    const fork = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "e2e4", bestSan: "Qe4+", pv: ["e2e4", "e8d7", "e4b7"] } as ReviewMove;
    engineResults.push(evaluation(900, fork.pv), evaluation(-900, ["e8d7", "e4b7"]));
    render(<ExercisePanel move={fork} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("e2", "e4");
    const group = await screen.findByRole("group", { name: "Quel est le thème tactique ?" });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
    expect(screen.getByLabelText(/^C’est le bon coup\. Quel est le thème tactique ?\?/)).toBeInTheDocument();
    expect(screen.queryByText(/Motif :/)).toBeNull();
    // As long as the question is asked, nothing allows skipping it.
    expect(screen.queryByRole("button", { name: /^Continuer|^Suivant|^Terminer/ })).toBeNull();
    await answerWhy(/Fourchette/);
    await waitFor(() => expect(screen.getByRole("log").textContent).toMatch(/^De4\+ est le meilleur coup/));
    expect(screen.getByText(/Motif : Fourchette/)).toBeInTheDocument();
  });

  it("signal tactique : rien ne menace, Galahad demande s’il y en a un et entoure la pièce en prise", async () => {
    const fen = "2b1k2r/8/p7/3n4/8/8/8/3R2K1 w - - 0 1";
    const hanging = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "d1d5", bestSan: "Rxd5", pv: ["d1d5"] } as ReviewMove;
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    const group = await screen.findByRole("group", { name: "Vois-tu un signal tactique ?" });
    expect(screen.getByLabelText(/^Rien d’immédiat ne te menace. Vois-tu un signal tactique ?/)).toBeInTheDocument();
    const none = within(group).getAllByRole("button").find((button) => /Aucun signal/.test(button.textContent ?? ""))!;
    fireEvent.click(none);
    await waitFor(() => expect(screen.getByRole("log").textContent).toMatch(/Non : son cavalier d5 est en prise. À toi de calculer./));
    expect(screen.queryByRole("group", { name: "Vois-tu un signal tactique ?" })).toBeNull();
  });

  it("pourquoi ça marche : nomme le leurre choisi", async () => {
    const fen = "4k3/1n6/8/8/8/8/4Q3/6K1 w - - 0 1";
    const fork = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "e2e4", bestSan: "Qe4+", pv: ["e2e4", "e8d7", "e4b7"] } as ReviewMove;
    engineResults.push(evaluation(900, fork.pv), evaluation(-900, ["e8d7", "e4b7"]));
    render(<ExercisePanel move={fork} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("e2", "e4");
    const group = await screen.findByRole("group", { name: "Quel est le thème tactique ?" });
    const decoy = within(group).getAllByRole("button").find((button) => !/Fourchette/.test(button.textContent ?? ""))!;
    const label = decoy.querySelector(".answer-text")!.textContent!;
    fireEvent.click(decoy);
    await waitFor(() => expect(screen.getByRole("log").textContent).toMatch(new RegExp(`^Non, pas “${label}”\\.`)));
  });

  it("pourquoi ça marche : une mauvaise réponse propose “Réessayer”, qui repose la question sans le leurre refusé", async () => {
    const fen = "4k3/1n6/8/8/8/8/4Q3/6K1 w - - 0 1";
    const fork = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "e2e4", bestSan: "Qe4+", pv: ["e2e4", "e8d7", "e4b7"] } as ReviewMove;
    engineResults.push(evaluation(900, fork.pv), evaluation(-900, ["e8d7", "e4b7"]));
    render(<ExercisePanel move={fork} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("e2", "e4");
    const group = await screen.findByRole("group", { name: "Quel est le thème tactique ?" });
    fireEvent.click(within(group).getAllByRole("button").find((button) => !/Fourchette/.test(button.textContent ?? ""))!);
    fireEvent.click(await screen.findByRole("button", { name: /Réessayer/ }));
    const again = await screen.findByRole("group", { name: "Quel est le thème tactique ?" });
    expect(within(again).getAllByRole("button")).toHaveLength(3);
    fireEvent.click(within(again).getAllByRole("button").find((button) => /Fourchette/.test(button.textContent ?? ""))!);
    await waitFor(() => expect(screen.queryByRole("group", { name: "Quel est le thème tactique ?" })).toBeNull());
    expect(screen.queryByRole("button", { name: /Réessayer/ })).toBeNull();
  });

  it("pourquoi ça marche : une réponse donnée dès que la question apparaît n’est pas effacée", async () => {
    const fen = "4k3/1n6/8/8/8/8/4Q3/6K1 w - - 0 1";
    const fork = { ...move, san: "Kh1", uci: "g1h1", fenBefore: fen, bestUci: "e2e4", bestSan: "Qe4+", pv: ["e2e4", "e8d7", "e4b7"] } as ReviewMove;
    engineResults.push(evaluation(900, fork.pv), evaluation(-900, ["e8d7", "e4b7"]));
    render(<ExercisePanel move={fork} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    await clickAsSoonAsShown(
      () => {
        const group = document.querySelector('[role="group"][aria-label="Quel est le thème tactique ?"]');
        return group && [...group.querySelectorAll("button")].find((button) => !/Fourchette/.test(button.textContent ?? ""));
      },
      () => play("e2", "e4"),
    );
    expect(screen.getByRole("button", { name: /Réessayer/ })).toBeInTheDocument();
  });

  it("deux meilleurs coups : la ligne recommandée part du coup joué, pas de celui de l'analyse", async () => {
    const twoBest = { ...move, san: "Nxc3", uci: "e2c3", fenBefore: "4k3/8/8/8/1B6/2r5/4N3/4K3 w - - 0 1", bestUci: "b4c3", bestSan: "Bxc3", pv: ["b4c3", "e8d7"] } as ReviewMove;
    engineResults.push(evaluation(300, ["e2c3", "e8d7"]), evaluation(-300, ["e8d7", "c3d5"]));
    render(<ExercisePanel move={twoBest} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    // The signal question (rook en prise) is answered before the move: the theme is not asked again.
    play("e2", "c3");
    fireEvent.click(await screen.findByRole("button", { name: "Voir la ligne recommandée" }));
    expect(screen.queryByRole("group", { name: "Quel est le thème tactique ?" })).toBeNull();
    expect(await screen.findByLabelText(/Tu as joué Cxc3\./)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Fxc3/)).toBeNull();
  });

  it("refuse un coup nettement moins bon et compte une tentative ratée", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(200, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    play("a2", "a3");
    expect(await screen.findByLabelText(/Il répond e5/)).toBeInTheDocument();
    expect(onAttemptRecorded).toHaveBeenCalledTimes(1);
    expect(onAttemptRecorded).toHaveBeenCalledWith(false);
    expect(recordPracticeAttempt).toHaveBeenCalledWith(false, move);
    expect(vi.mocked(recordAdaptiveAttempt).mock.calls[0][2]).toMatchObject({ ok: false, solutionShown: false });
  });


  it("ne présente pas de nouveau la position après “Réessayer”", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(200, ["e7e5"]));
    renderExercise();
    play("a2", "a3");
    await screen.findByLabelText(/Il répond e5/);
    fireEvent.click(screen.getByRole("button", { name: /Réessayer/ }));
    expect(await screen.findByLabelText("Trait aux Blancs.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/trait aux/)).not.toBeInTheDocument();
  });

  it("“Rejouer” repart de la position de départ sans rien compter de plus", async () => {
    vi.mocked(recordPracticeAttempt).mockClear();
    vi.mocked(recordAdaptiveAttempt).mockClear();
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]), evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    play("e2", "e4");
    await screen.findByLabelText(/e4 est le meilleur coup/);
    fireEvent.click(screen.getByRole("button", { name: /Rejouer/ }));
    expect(screen.queryByLabelText(/e4 est le meilleur coup/)).not.toBeInTheDocument();
    play("e2", "e4");
    await screen.findByLabelText(/e4 est le meilleur coup/);
    expect(onAttemptRecorded).toHaveBeenCalledTimes(1);
    expect(recordPracticeAttempt).toHaveBeenCalledTimes(1);
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
  });

  it("ne compte pas du premier coup une réussite après un essai raté", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(200, ["e7e5"]), evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    play("a2", "a3");
    await screen.findByLabelText(/Il répond e5/);
    fireEvent.click(screen.getByRole("button", { name: /Réessayer/ }));
    play("e2", "e4");
    await screen.findByLabelText(/e4 est le meilleur coup/);
    expect(onAttemptRecorded).toHaveBeenLastCalledWith(true, false);
  });

  it("ne compte pas du premier coup une réussite après un indice", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    fireEvent.click(await screen.findByRole("button", { name: /Indice 0\/3/ }));
    await screen.findByRole("button", { name: /Indice 1\/3/ });
    play("e2", "e4");
    await screen.findByLabelText(/e4 est le meilleur coup/);
    // The first hint (the motif) already counts as help.
    expect(onAttemptRecorded).toHaveBeenLastCalledWith(false, false);
  });

  it("ne compte qu'une tentative même si le joueur rate plusieurs fois", async () => {
    engineResults.push(evaluation(30, ["e2e4"]), evaluation(200, ["e7e5"]), evaluation(30, ["e2e4"]), evaluation(200, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    play("a2", "a3");
    await screen.findByLabelText(/Il répond e5/);
    fireEvent.click(screen.getByRole("button", { name: /Réessayer/ }));
    play("a2", "a3");
    await waitFor(() => expect(engineResults).toHaveLength(0));
    await screen.findByLabelText(/Il répond e5/);
    expect(onAttemptRecorded).toHaveBeenCalledTimes(1);
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
  });

  // Hints 1 (motif) and 2 (piece) are displayed as is; the 3rd press on “Indice” gives the solution (no more dedicated button).
  const clickHint = (times: number) => { for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole("button", { name: /Indice/ })); };

  it("le 3e indice affiche la solution et la compte comme un échec, une seule fois", async () => {
    renderExercise();
    expect(screen.queryByRole("button", { name: /^Solution/ })).not.toBeInTheDocument();
    clickHint(2);
    expect(recordAdaptiveAttempt).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/^Solution : /)).not.toBeInTheDocument();
    clickHint(1);
    expect(await screen.findByLabelText(/^Solution : e4/)).toBeInTheDocument();
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
    expect(vi.mocked(recordAdaptiveAttempt).mock.calls[0][2]).toMatchObject({ ok: false, hints: 3, solutionShown: true });
    expect(screen.getByRole("button", { name: /Indice/ })).toBeDisabled();
  });

  it("ne compte pas comme réussite le coup joué après les 3 indices (solution affichée)", async () => {
    engineResults.push(evaluation(30, ["e2e4", "e7e5"]), evaluation(-30, ["e7e5"]));
    const onAttemptRecorded = renderExercise();
    clickHint(3);
    await screen.findByLabelText(/^Solution : e4/);
    play("e2", "e4");
    await waitFor(() => expect(onAttemptRecorded).toHaveBeenCalled());
    expect(onAttemptRecorded).toHaveBeenCalledWith(false, false);
    expect(recordPracticeAttempt).not.toHaveBeenCalledWith(true, move);
  });

  it("Galahad propose de suivre la ligne, et son clic l'ouvre", async () => {
    const queenHangs = { ...move, fenBefore: "rnb1kbnr/pppp1ppp/8/4p3/7q/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 3", bestUci: "f3h4", bestSan: "Nxh4", pv: ["f3h4", "g8f6", "g2g3"] } as ReviewMove;
    render(<ExercisePanel move={queenHangs} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    closeCandidates("e2", "e4");
    clickHint(3);
    const toggle = await screen.findByRole("button", { name: "Voir la ligne recommandée" });
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Fermer la ligne et revenir à la position" })).toBeInTheDocument();
  });

  it("dans la ligne, chaque avance montre le coup suivant, sans question", async () => {
    const queenHangs = { ...move, fenBefore: "rnb1kbnr/pppp1ppp/8/4p3/7q/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 3", bestUci: "f3h4", bestSan: "Nxh4", pv: ["f3h4", "g8f6", "g2g3", "f8c5"] } as ReviewMove;
    render(<ExercisePanel move={queenHangs} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    closeCandidates("e2", "e4");
    clickHint(3);
    fireEvent.click(await screen.findByRole("button", { name: "Voir la ligne recommandée" }));
    fireEvent.keyDown(window, { key: "ArrowRight" }); // Nxh4
    fireEvent.keyDown(window, { key: "ArrowRight" }); // Nf6, the opponent's reply: shown at once
    await waitFor(() => expect(screen.getByRole("log").textContent).toMatch(/^C.est sa meilleure défense/));
    expect(screen.getByRole("log").textContent).not.toMatch(/que joue-t-il/);
  });

  it("les touches actionnent les boutons, jamais un bouton désactivé", async () => {
    renderExercise();
    fireEvent.keyDown(window, { key: "i" });
    expect(screen.getByRole("button", { name: /Indice 1\/3/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "i", ctrlKey: true });
    expect(screen.getByRole("button", { name: /Indice 1\/3/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "i" });
    expect(screen.getByRole("button", { name: /Indice 2\/3/ })).toBeInTheDocument();
    expect(recordAdaptiveAttempt).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "I" });
    expect(await screen.findByLabelText(/^Solution : e4/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Indice 3\/3/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "i" });
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
  });

  it("ne recompte pas la solution après un coup raté déjà enregistré", async () => {
    engineResults.push(evaluation(30, ["e2e4"]), evaluation(200, ["e7e5"]));
    renderExercise();
    play("a2", "a3");
    await screen.findByLabelText(/Il répond e5/);
    clickHint(3);
    expect(await screen.findByLabelText(/^Solution : e4/)).toBeInTheDocument();
    expect(recordAdaptiveAttempt).toHaveBeenCalledTimes(1);
  });

  it("ne sort le conseil du thème que si l'essai l'illustre", async () => {
    const failThrice = async (id: string) => {
      const theme = { id, title: "Thème", rule: "", tips: ["Conseil du thème"] };
      const view = render(<ExercisePanel move={move} context={{ theme }} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
      for (let attempt = 0; attempt < 3; attempt++) {
        engineResults.push(evaluation(30, ["e2e4"]), evaluation(200, ["e7e5"]));
        play("a2", "a3");
        await screen.findByLabelText(/Il répond e5/);
        await waitFor(() => expect(engineResults).toHaveLength(0));
        if (attempt < 2) fireEvent.click(screen.getByRole("button", { name: /Réessayer/ }));
      }
      const shown = screen.getByRole("log").textContent ?? "";
      view.unmount();
      return shown;
    };
    expect(await failThrice("safety")).not.toContain("Conseil du thème");
    expect(await failThrice("calculation")).toContain("Conseil du thème");
  });

  it("ne compte rien quand le moteur échoue", async () => {
    const onAttemptRecorded = renderExercise();
    play("e2", "e4");
    expect(await screen.findByLabelText(/La vérification moteur n’a pas abouti/)).toBeInTheDocument();
    expect(onAttemptRecorded).not.toHaveBeenCalled();
    expect(recordAdaptiveAttempt).not.toHaveBeenCalled();
  });

  it("un indice demandé dès qu’un nouveau message apparaît n’est pas effacé", async () => {
    renderExercise();
    // The engine fails: the new message and the enabled “Indice” button reach the screen together.
    await clickAsSoonAsShown(
      () => (screen.queryByLabelText(/La vérification moteur n’a pas abouti/) ? screen.queryByRole("button", { name: /Indice 0\/3/, hidden: false }) as HTMLButtonElement | null : null),
      () => play("e2", "e4"),
    );
    expect(document.querySelector('[data-mood="hint"]')).not.toBeNull();
  });
});

describe("ExercisePanel : jouer à la place de l'adversaire", () => {
  const offered = { ...move, fenBefore: "4k3/8/8/8/1q6/2N5/P7/4K3 w - - 0 1", san: "Ke2", uci: "e1e2", evalBefore: -800, evalAfterForMover: -900, bestUci: "a2a3", bestSan: "a3", pv: ["a2a3", "b4b6"] } as unknown as ReviewMove;

  beforeEach(() => {
    engineResults.length = 0;
  });

  it("revient sur sa réponse, joue une autre prise à sa place, et le moteur attend", async () => {
    engineResults.push(evaluation(-800, ["a2a3", "b4b6"]), evaluation(800, ["b4b6"]));
    render(<ExercisePanel move={offered} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("a2", "a3");
    const proceed = await screen.findByRole("button", { name: /^Continuer/ });
    engineResults.push(evaluation(800, ["b4b6"]));
    fireEvent.click(proceed);
    const back = screen.getByRole("button", { name: "Coup précédent" });
    await waitFor(() => expect(back).toBeEnabled(), { timeout: 3000 });
    const reply = await screen.findByLabelText(/L’adversaire joue/);
    const replyText = reply.getAttribute("aria-label");

    fireEvent.click(back);
    await screen.findByLabelText(/c’est à lui de jouer/);
    fireEvent.click(screen.getByRole("button", { name: "Coup suivant" }));
    expect((await screen.findByLabelText(/L’adversaire joue/)).getAttribute("aria-label")).toBe(replyText);
    fireEvent.click(back);

    engineResults.push(evaluation(800, ["b4b6"]), evaluation(-400, ["e1e2"]), evaluation(0, ["e1e2"]));
    await screen.findByLabelText(/c’est à lui de jouer/);
    play("b4", "c3");
    await screen.findByLabelText(/Tu joues Dxc3\+ à sa place : grosse erreur\. À toi de la punir\./);
    expect(engineResults).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Coup suivant" })).toBeDisabled();
    engineResults.length = 0;
  });
});

describe("ExercisePanel : que veut l'adversaire ?", () => {
  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });
  beforeEach(() => localStorage.removeItem(THREAT_READING_KEY));
  const hanging = { ...move, fenBefore: "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1", bestUci: "c3d5", bestSan: "Nd5", pv: ["c3d5"] } as ReviewMove;

  it("pendant la question : boutons A, B, C et “?” sous l'échiquier, ni Indice ni Réessayer, et A répond comme le coup joué", async () => {
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    for (const name of ["A", "B", "C", "Autre réponse"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Indice/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Réessayer/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    expect(screen.queryByRole("button", { name: "A" })).toBeNull();
    expect(screen.getByRole("button", { name: /Indice/ })).toBeInTheDocument();
  });

  it("pose la question quand une pièce est en prise, et donne la menace après la réponse, qui reste affichée jusqu’au coup suivant", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
      expect(screen.queryByRole("group", { name: "Que veut l’adversaire ?" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Autre réponse" }));
      expect(screen.queryByRole("button", { name: "Autre réponse" })).toBeNull();
      await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Non : il menace Fxc3+."));
      expect(screen.getByRole("log").textContent).not.toContain("c’était");
      const arrows = () => document.querySelectorAll(".best-moves-arrows").length;
      const shown = arrows();
      // Nothing changes by itself, however long the player takes.
      await act(async () => { vi.advanceTimersByTime(60000); });
      expect(screen.getByRole("log").textContent).toContain("Non : il menace Fxc3+.");
      expect(screen.getByRole("log").textContent).not.toContain("Trait aux");
      expect(screen.queryByRole("button", { name: /Réessayer/ })).toBeNull();
      expect(arrows()).toBe(shown);
      expect(loadThreatReading().capture).toMatchObject({ right: 0, total: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("après une mauvaise réponse, la menace est montrée : pas de “Réessayer”, on passe au coup", async () => {
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Autre réponse" }));
    await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Non : il menace Fxc3+."));
    expect(screen.queryByRole("button", { name: /Réessayer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "A" })).toBeNull();
    expect(screen.getByRole("button", { name: /Indice/ })).toBeInTheDocument();
    expect(loadThreatReading().capture).toMatchObject({ total: 1 });
  });

  it("pendant la question, un clic sur sa propre pièce puis sur une case ne joue pas le coup", () => {
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    fireEvent.click(screen.getByTestId("sq-c3"));
    fireEvent.click(screen.getByTestId("sq-d5"));
    expect(screen.getByRole("button", { name: "Autre réponse" })).toBeInTheDocument();
  });

  it("efface la flèche montrée après la réponse dès qu'on clique sur le plateau", async () => {
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Autre réponse" }));
    await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Non : il menace Fxc3+."));
    const arrows = () => document.querySelectorAll(".best-moves-arrows").length;
    const shown = arrows();
    expect(shown).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId("sq-a2"));
    expect(arrows()).toBeLessThan(shown);
  });

  it("invite à jouer après une bonne réponse", async () => {
    render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    drawArrow("b4", "c3");
    await waitFor(() => expect(screen.getByRole("log").textContent).toMatch(/il (menace|vise) Fxc3\+\. Trait aux (Blancs|Noirs)\./));
    expect(loadThreatReading().capture).toMatchObject({ right: 1, total: 1 });
  });

  it("rappelle la menace quand le coup joué la laisse passer", async () => {
    const replay = async (answer: () => void, line: string) => {
      engineResults.push(evaluation(30, ["c3d5"]), evaluation(300, ["b4c3"]));
      const { unmount } = render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
      answer();
      play("a2", "a3");
      await waitFor(() => expect(screen.getByRole("log").textContent).toContain(line));
      unmount();
    };
    await replay(() => fireEvent.click(screen.getByRole("button", { name: "Autre réponse" })), "Je te l’avais dit.");
    await replay(() => drawArrow("b4", "c3"), "Tu l’avais pourtant vu.");
  });

  it("trace une flèche par réponse le temps de la question, puis n'en garde aucune après une bonne réponse", () => {
    const { container } = render(<ExercisePanel move={hanging} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    expect(container.querySelectorAll(".best-moves-arrows")).toHaveLength(6);
    drawArrow("b4", "c3");
    expect(container.querySelectorAll(".best-moves-arrows")).toHaveLength(0);
  });

  it("après une mauvaise réponse, ne laisse que la vraie menace, en rouge", () => {
    const decoy = { ...move, fenBefore: "4r1k1/8/8/2n5/4P3/3P1P2/8/6K1 w - - 0 1", bestUci: "d3d4", bestSan: "d4", pv: ["d3d4"] } as ReviewMove;
    const { container } = render(<ExercisePanel move={decoy} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    expect(container.querySelectorAll(".best-moves-arrows")).toHaveLength(6);
    drawArrow("e8", "e4");
    expect(container.querySelectorAll(".best-moves-arrows")).toHaveLength(1);
    expect(screen.getByRole("log").querySelector("[aria-label*='il menace Cxd3']")).not.toBeNull();
  });

  it("se tait quand l'adversaire ne menace rien", () => {
    renderExercise();
    expect(screen.queryByRole("group", { name: "Que veut l’adversaire ?" })).toBeNull();
  });
});

describe("ExercisePanel : séquence de mat forcé", () => {
  const mateEval = (mate: number, pv: string[]): EngineEval => ({ scoreCp: null, mate, pv, depth: 12 }) as unknown as EngineEval;
  // Ra7 then Kg8 forced, then Ra8#: mate in 2.
  const mateInTwo = { ...move, san: "Rg1", uci: "a1g1", fenBefore: "7k/8/6K1/8/8/8/8/R7 w - - 0 1", evalBefore: 100000, evalBeforeMate: 2, bestUci: "a1a7", bestSan: "Ra7", pv: ["a1a7", "h8g8", "a7a8"] } as unknown as ReviewMove;

  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });

  beforeEach(() => {
    engineResults.length = 0;
  });

  it("l'adversaire répond seul après le premier coup du mat, puis le mat termine l'exercice, dès la première fois", async () => {
    engineResults.push(mateEval(2, mateInTwo.pv), mateEval(-1, ["h8g8", "a7a8"]));
    const onAttemptRecorded = vi.fn();
    render(<ExercisePanel move={mateInTwo} onClose={vi.fn()} onAttemptRecorded={onAttemptRecorded} />);
    play("a1", "a7");
    expect(await screen.findByText(/L’adversaire a répondu Rg8\. Trouve la suite !/, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(onAttemptRecorded).not.toHaveBeenCalled();

    play("a7", "a8");
    expect(await screen.findByText("Échec et mat !")).toBeInTheDocument();
    expect(onAttemptRecorded).toHaveBeenCalledWith(true, true);
  });

  it("un mat long part de la position de la partie : Galahad n'en joue aucun coup", () => {
    const fenBefore = "8/8/3k4/8/8/8/8/RR4K1 w - - 0 40";
    const mateInSeven = { ...mateInTwo, fenBefore, evalBeforeMate: 7, pv: ["g1g2", "d6d5", "g2g1", "d5d6", "b1b5", "d6c6", "b5h5", "c6d6", "a1a6", "d6e7", "h5h7", "e7f8", "a6a8"], bestUci: "g1g2", bestSan: "Kg2" } as unknown as ReviewMove;
    render(<ExercisePanel move={mateInSeven} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    expect(screen.getByRole("log").textContent).not.toContain("J’ai joué");
    closeCandidates("g1", "g2");
    fireEvent.click(screen.getByRole("button", { name: /Indice/ }));
    expect(screen.getByRole("log").textContent).toContain("Il y a un mat en 7.");
  });

  it("la longueur du mat n'est donnée que par le premier indice", async () => {
    render(<ExercisePanel move={mateInTwo} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    closeCandidates("a1", "a7");
    expect(screen.getByRole("log").textContent).not.toContain("mat en");
    fireEvent.click(screen.getByRole("button", { name: /Indice/ }));
    await waitFor(() => expect(screen.getByRole("log").textContent).toContain("Il y a un mat en 2."));
  });

  it("un mat en un coup joué directement est accepté sans interroger le moteur", async () => {
    const mateInOne = { ...mateInTwo, fenBefore: "7k/R7/6K1/8/8/8/8/8 w - - 0 1", evalBeforeMate: 1, bestUci: "a7a8", bestSan: "Ra8#", pv: ["a7a8"] } as unknown as ReviewMove;
    const onAttemptRecorded = vi.fn();
    render(<ExercisePanel move={mateInOne} onClose={vi.fn()} onAttemptRecorded={onAttemptRecorded} />);
    play("a7", "a8");
    expect(await screen.findByText("Échec et mat !")).toBeInTheDocument();
    expect(onAttemptRecorded).toHaveBeenCalledWith(true, true);
    expect(engineResults).toHaveLength(0);
    // The game is over on the board: it can be played again, not carried on.
    expect(screen.getByRole("button", { name: /^Rejouer/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Continuer/ })).toBeNull();
  });
});

describe("ExercisePanel : trouve la réfutation", () => {
  beforeAll(() => { Element.prototype.scrollTo = () => {}; });
  beforeEach(() => { engineResults.length = 0; });

  // Nc3 leaves the knight without a defender: Bxc3 wins it.
  const hangs = { ...move, fenBefore: "4k3/8/8/8/1b6/8/P4PPP/3N1K2 w - - 0 1", bestUci: "d1e3", bestSan: "Ne3", pv: ["d1e3"] } as ReviewMove;

  // Drawn with the same fixed randomness as the panel (the file's `beforeEach` is not active while the suite is collected): the
  // decoys, and their order, then match the ones the panel shows.
  const quiz = (() => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try { return refutationQuestion("4k3/8/8/8/1b6/2N5/P4PPP/5K2 b - - 1 1", "b4c3")!; } finally { random.mockRestore(); }
  })();
  const right = quiz.choices.findIndex((choice) => choice.correct);
  const buttonName = (index: number) => (quiz.choices[index].uci ? "ABC"[index] : "Autre réponse");

  it("demande la réponse adverse avant de la montrer, puis donne la règle à retenir", async () => {
    engineResults.push(evaluation(0, ["d1e3"]), evaluation(300, ["b4c3", "f1e2", "e8e7"]));
    render(<ExercisePanel move={hangs} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("d1", "c3");
    await screen.findByRole("button", { name: "Autre réponse" });
    for (const name of ["A", "B", "C"]) expect(screen.getByRole("button", { name })).toHaveTextContent(name);
    expect(screen.queryByRole("button", { name: /Indice|Réessayer/ })).toBeNull();
    expect(screen.queryByText(/demande-toi ce qu’il peut prendre/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: buttonName(right) }));
    expect(await screen.findByText("À retenir : avant de valider, demande-toi ce qu’il peut prendre.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Autre réponse" })).not.toBeInTheDocument();
  });

  it("nomme le leurre choisi quand la réponse est fausse", async () => {
    engineResults.push(evaluation(0, ["d1e3"]), evaluation(300, ["b4c3", "f1e2", "e8e7"]));
    render(<ExercisePanel move={hangs} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    play("d1", "c3");
    await screen.findByRole("button", { name: "Autre réponse" });
    const decoy = quiz.choices.findIndex((choice) => choice.uci && !choice.correct);
    const san = quiz.choices[decoy].text;
    fireEvent.click(screen.getByRole("button", { name: buttonName(decoy) }));
    expect(await screen.findByLabelText(new RegExp(`^Non, pas ${san.replace(/[+]/g, "\+")}\.`))).toBeInTheDocument();
  });

  it("une réponse donnée dès que la question apparaît n’est pas effacée", async () => {
    engineResults.push(evaluation(0, ["d1e3"]), evaluation(300, ["b4c3", "f1e2", "e8e7"]));
    render(<ExercisePanel move={hangs} onClose={vi.fn()} onAttemptRecorded={vi.fn()} />);
    // The observer first fires once `play` is over: any question asked before the move is already closed.
    await clickAsSoonAsShown(
      () => screen.queryByRole("button", { name: buttonName(right) }) as HTMLButtonElement | null,
      () => play("d1", "c3"),
    );
    expect(screen.getByText("À retenir : avant de valider, demande-toi ce qu’il peut prendre.")).toBeInTheDocument();
  });
});

describe("second try in a session", () => {
  const puzzle = { ...move, puzzle: { id: "retry1", rating: 1200, theme: "fork", setupUci: "" }, pv: ["e2e4"] } as unknown as ReviewMove;
  const saved = () => localStorage.getItem("chessgraal-puzzles-v1");
  beforeEach(() => localStorage.removeItem("chessgraal-puzzles-v1"));

  it("reports a failure once, on the wrong move", () => {
    const onNeedsRetry = vi.fn();
    render(<ExercisePanel move={puzzle} onClose={vi.fn()} onNeedsRetry={onNeedsRetry} />);
    play("a2", "a3");
    expect(onNeedsRetry).toHaveBeenCalledTimes(1);
    expect(saved()).not.toBeNull();
  });

  it.each([[1, 0], [2, 1], [3, 1]])("with %i hint(s) used, asks for %i second try", async (hints, retries) => {
    const onNeedsRetry = vi.fn(), onAttemptRecorded = vi.fn();
    render(<ExercisePanel move={puzzle} onClose={vi.fn()} onNeedsRetry={onNeedsRetry} onAttemptRecorded={onAttemptRecorded} />);
    for (let i = 0; i < hints; i++) fireEvent.click(screen.getByRole("button", { name: /Indice/ }));
    play("e2", "e4");
    await waitFor(() => expect(onAttemptRecorded).toHaveBeenCalled());
    expect(onNeedsRetry).toHaveBeenCalledTimes(retries);
  });

  it("changes neither the rating nor the score, failed then solved", async () => {
    const onNeedsRetry = vi.fn(), onRetried = vi.fn(), onAttemptRecorded = vi.fn();
    render(<ExercisePanel move={puzzle} retry onClose={vi.fn()} onNeedsRetry={onNeedsRetry} onRetried={onRetried} onAttemptRecorded={onAttemptRecorded} />);
    play("a2", "a3");
    fireEvent.click(await screen.findByRole("button", { name: /Réessayer|Annuler/ }));
    expect(onRetried).not.toHaveBeenCalled();
    play("e2", "e4");
    await waitFor(() => expect(onRetried).toHaveBeenCalledTimes(1));
    expect(onNeedsRetry).not.toHaveBeenCalled();
    expect(onAttemptRecorded).not.toHaveBeenCalled();
    expect(saved()).toBeNull();
  });
});
