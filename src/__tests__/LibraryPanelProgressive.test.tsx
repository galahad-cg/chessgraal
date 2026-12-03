import { act, cleanup, fireEvent, render } from "@testing-library/react";
import LibraryPanel from "../components/library/LibraryPanel";
import type { LibraryGame } from "../lib/library";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const games: LibraryGame[] = Array.from({ length: 80 }, (_, index) => ({
  id: `g${index}`,
  date: "2026.03.10",
  white: `Blanc${index}`,
  black: `Noir${index}`,
  result: "1-0",
  pgn: "1. e4 e5 1-0",
}));

function renderPanel(onAnalyze = vi.fn()) {
  return render(
    <LibraryPanel
      games={games}
      onAnalyze={onAnalyze}
      onAnalyzeSelected={() => {}}
      analysisBusy={false}
      bulkProgress={null}
      bulkStatus=""
      positionProgress={{ done: 0, total: 0, label: "" }}
      analysisError=""
      analyzingGameId=""
      onImport={() => {}}
      onOpenSettings={() => {}}
      onRemoveDuplicates={() => {}}
      onResetAll={() => {}}
    />,
  );
}

describe("LibraryPanel : rendu progressif", () => {
  it("monte d'abord un premier lot de cartes puis complète la liste", () => {
    vi.useFakeTimers();
    const { container } = renderPanel();
    expect(container.querySelectorAll(".library-card").length).toBe(8);
    for (let i = 0; i < 6; i += 1) act(() => { vi.advanceTimersByTime(100); });
    expect(container.querySelectorAll(".library-card").length).toBe(80);
  });

  it("une carte garde sa réaction au clic après les lots (rappel le plus récent)", () => {
    vi.useFakeTimers();
    const onAnalyze = vi.fn();
    const { container } = renderPanel(onAnalyze);
    for (let i = 0; i < 6; i += 1) act(() => { vi.advanceTimersByTime(100); });
    fireEvent.click(container.querySelectorAll(".library-card")[3]);
    expect(onAnalyze).toHaveBeenCalledTimes(1);
    expect(onAnalyze.mock.calls[0][0].id).toBe("g3");
  });

  it("un appui long au doigt sélectionne la carte, sans ouvrir la partie au relâchement ; un défilement l'annule", () => {
    vi.useFakeTimers();
    const onAnalyze = vi.fn();
    const { container } = renderPanel(onAnalyze);
    for (let i = 0; i < 6; i += 1) act(() => { vi.advanceTimersByTime(100); });
    const card = container.querySelectorAll(".library-card")[0];
    fireEvent.pointerDown(card, { pointerType: "touch", clientX: 10, clientY: 10 });
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.pointerUp(card, { pointerType: "touch" });
    fireEvent.click(card);
    expect(onAnalyze).not.toHaveBeenCalled();
    expect(card.classList.contains("is-selected")).toBe(true);
    const other = container.querySelectorAll(".library-card")[1];
    fireEvent.pointerDown(other, { pointerType: "touch", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(other, { pointerType: "touch", clientX: 10, clientY: 60 });
    act(() => { vi.advanceTimersByTime(500); });
    expect(other.classList.contains("is-selected")).toBe(false);
  });

  it("en sélection multiple, toucher une carte ou son bouton la (dé)sélectionne sans lancer d'analyse", () => {
    vi.useFakeTimers();
    const onAnalyze = vi.fn();
    const { container } = renderPanel(onAnalyze);
    for (let i = 0; i < 6; i += 1) act(() => { vi.advanceTimersByTime(100); });
    const cards = () => container.querySelectorAll(".library-card");
    fireEvent.click(cards()[0].querySelector(".library-check")!);
    fireEvent.click(cards()[1]);
    fireEvent.click(cards()[2].querySelector(".library-open")!);
    expect(cards()[2].querySelector(".library-open")!.textContent).toBe("Retirer");
    expect(cards()[5].querySelector(".library-open")!.textContent).toBe("Sélectionner");
    expect(onAnalyze).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".library-card.is-selected").length).toBe(3);
    fireEvent.click(cards()[1]);
    expect(container.querySelectorAll(".library-card.is-selected").length).toBe(2);
  });
});
