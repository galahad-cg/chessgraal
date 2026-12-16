import { fireEvent, render, screen } from "@testing-library/react";
import CandidateExplorer from "../components/review/CandidateExplorer";
import type { useCandidateLines } from "../hooks/useCandidateLines";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function candidates(overrides: Partial<ReturnType<typeof useCandidateLines>> = {}): ReturnType<typeof useCandidateLines> {
  return {
    lines: [],
    count: 3,
    loading: false,
    error: "",
    retry: vi.fn(),
    selected: null,
    selectedLine: null,
    ply: 0,
    lineFen: null,
    hovered: null,
    setHovered: vi.fn(),
    showLine: vi.fn(),
    exitLine: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useCandidateLines>;
}

const line = (pv: string[], scoreCp: number, mate?: number) => ({ pv, scoreCp, depth: 12, mate });

describe("CandidateExplorer", () => {
  it("affiche des squelettes tant que les variantes ne sont pas calculées", () => {
    const { container } = render(<CandidateExplorer fen={START} candidates={candidates()} />);
    expect(container.querySelectorAll(".candidate-skeleton")).toHaveLength(3);
  });

  it("réserve par un squelette chaque ligne demandée pas encore calculée", () => {
    const { container } = render(<CandidateExplorer fen={START} candidates={candidates({ count: 3, loading: true, lines: [line(["e2e4"], 30)] as never })} />);
    expect(container.querySelectorAll(".candidate-skeleton")).toHaveLength(2);
    expect(container.querySelectorAll(".candidate-item")).toHaveLength(3);
  });

  it("le nombre de squelettes suit le réglage, et ils disparaissent une fois le calcul fini", () => {
    const view = render(<CandidateExplorer fen={START} candidates={candidates({ count: 5, loading: true, lines: [line(["e2e4"], 30)] as never })} />);
    expect(view.container.querySelectorAll(".candidate-skeleton")).toHaveLength(4);
    view.rerender(<CandidateExplorer fen={START} candidates={candidates({ count: 5, loading: false, lines: [line(["e2e4"], 30), line(["d2d4"], 20)] as never })} />);
    expect(view.container.querySelectorAll(".candidate-skeleton")).toHaveLength(0);
  });

  it("lays out the skeletons in the same columns as the cards", () => {
    const list = (overrides: Parameters<typeof candidates>[0]) => render(<CandidateExplorer fen={START} candidates={candidates(overrides)} />).container.querySelector<HTMLElement>(".candidate-list")!;
    const loading = list({ count: 5, loading: true });
    const loaded = list({ count: 5, lines: ["e2e4", "d2d4", "c2c4", "g1f3", "b1c3"].map((move) => line([move], 20)) as never });
    expect(loading.className).toBe(loaded.className);
    expect(loading.style.getPropertyValue("--candidate-count")).toBe("5");
    expect(loaded.style.getPropertyValue("--candidate-count")).toBe("5");
  });

  it("affiche les coups en SAN et le score", () => {
    render(<CandidateExplorer fen={START} candidates={candidates({ lines: [line(["e2e4", "e7e5"], 30)] as never })} />);
    expect(screen.getByText("e4")).toBeInTheDocument();
    expect(screen.getByText("e5")).toBeInTheDocument();
  });

  it("affiche le score du point de vue des Blancs, comme la barre : le chiffre du meilleur coup noir est négatif", () => {
    const blackToMove = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const { container } = render(
      <CandidateExplorer fen={blackToMove} candidates={candidates({ lines: [line(["e7e5"], 100), line(["c7c5"], 20)] as never })} />,
    );
    const scores = [...container.querySelectorAll(".candidate-score")].map((el) => el.textContent ?? "");
    expect(scores[0]).toMatch(/^-1[.,]00$/);
    expect(scores[1]).toMatch(/^-0[.,]20$/);
  });

  it("rejoue la variante au clic", () => {
    const showLine = vi.fn();
    render(<CandidateExplorer fen={START} candidates={candidates({ showLine, lines: [line(["e2e4"], 30)] as never })} />);
    fireEvent.click(screen.getByRole("button", { name: /e4/ }));
    expect(showLine).toHaveBeenCalledWith(0, 1);
  });

  it("la ligne du coup joué porte son verdict réel ; les autres lignes, leur classement face à la meilleure", () => {
    const { container } = render(
      <CandidateExplorer fen={START} playedUci="d2d4" playedClass="blunder" candidates={candidates({ lines: [line(["e2e4"], 30), line(["d2d4"], -200)] as never })} />,
    );
    expect([...container.querySelectorAll(".candidate-item")].map((card) => card.classList.contains("is-played"))).toEqual([false, true]);
    const marks = [...container.querySelectorAll<HTMLElement>(".candidate-played")];
    expect(marks.map((mark) => [mark.closest(".candidate-item")?.textContent?.includes("d4"), mark.style.getPropertyValue("--played")])).toEqual([
      [false, "var(--cls-best)"],
      [true, "var(--cls-blunder)"],
    ]);
  });

  it("hors revue (aucun coup joué), les cartes n'ont pas de pastille", () => {
    const { container } = render(<CandidateExplorer fen={START} candidates={candidates({ lines: [line(["e2e4"], 30), line(["d2d4"], -200)] as never })} />);
    expect(container.querySelectorAll(".candidate-played")).toHaveLength(0);
  });

  it("une ligne au moins “Erreur” et moins bonne que le coup joué est grisée et non ouvrable", () => {
    const { container } = render(
      <CandidateExplorer fen={START} playedUci="e2e4" playedClass="best" candidates={candidates({ lines: [line(["e2e4"], 30), line(["d2d4"], 20), line(["a2a3"], -300)] as never })} />,
    );
    const cards = [...container.querySelectorAll<HTMLButtonElement>(".candidate-item")];
    expect(cards.map((card) => card.getAttribute("aria-disabled") === "true")).toEqual([false, false, true]);
  });

  it("→ at the end of the open variation carries on once per press, not on a held key", () => {
    const onAfterEnd = vi.fn();
    const lines = [line(["e2e4"], 30)];
    render(<CandidateExplorer fen={START} onAfterEnd={onAfterEnd} candidates={candidates({ selected: 0, selectedLine: lines[0] as never, ply: 1, lines: lines as never })} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    expect(onAfterEnd).toHaveBeenCalledTimes(1);
  });

  it("propose de réessayer en cas d'erreur", () => {
    const retry = vi.fn();
    render(<CandidateExplorer fen={START} candidates={candidates({ error: "Moteur indisponible", retry })} />);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(retry).toHaveBeenCalled();
  });
  it("folds while the moves are hidden, and gives the saved choice back afterwards", () => {
    localStorage.setItem("chessgraal-variants-open-v1", "1");
    const props = { fen: START, candidates: candidates({ lines: [line(["e2e4"], 30)] as never }) };
    const view = render(<CandidateExplorer {...props} optIn />);
    const title = screen.getByRole("button", { name: "Variantes Stockfish" });
    expect(title).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(title);
    expect(title).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(title);
    expect(localStorage.getItem("chessgraal-variants-open-v1")).toBe("1");
    view.rerender(<CandidateExplorer {...props} />);
    expect(title).toHaveAttribute("aria-expanded", "true");
    localStorage.removeItem("chessgraal-variants-open-v1");
  });
});
