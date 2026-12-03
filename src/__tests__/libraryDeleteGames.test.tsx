import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LibraryPanel from "../components/library/LibraryPanel";
import UndoToast from "../components/UndoToast";
import { addPgnToLibrary, loadLibrary, removeLibraryGames, restoreLibraryGames, type LibraryGame } from "../lib/library";

const PGN_A = '[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0';
const PGN_B = '[White "Carl"]\n[Black "Dora"]\n[Result "0-1"]\n\n1. d4 d5 2. c4 e6 0-1';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("suppression de parties", () => {
  it("removeLibraryGames ne retire que les parties demandées, restoreLibraryGames les remet", () => {
    const [a] = addPgnToLibrary(PGN_A);
    addPgnToLibrary(PGN_B);
    expect(loadLibrary()).toHaveLength(2);
    expect(removeLibraryGames([a.id, "inconnue"])).toBe(1);
    expect(loadLibrary().map((game) => game.id)).not.toContain(a.id);
    expect(loadLibrary()).toHaveLength(1);
    restoreLibraryGames([a]);
    restoreLibraryGames([a]);
    expect(loadLibrary().map((game) => game.id)).toContain(a.id);
    expect(loadLibrary()).toHaveLength(2);
  });

  it("le bouton Supprimer appelle onDeleteGames tout de suite, sans confirmation", () => {
    const games: LibraryGame[] = addPgnToLibrary(PGN_A);
    const onDeleteGames = vi.fn();
    render(
      <LibraryPanel games={games} onAnalyze={vi.fn()} onAnalyzeSelected={vi.fn()} onDeleteGames={onDeleteGames}
        analysisBusy={false} bulkProgress={null} bulkStatus="" positionProgress={{ done: 0, total: 0, label: "" }} analysisError="" analyzingGameId={null} />,
    );
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    fireEvent.click(screen.getByRole("button", { name: /Supprimer/ }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onDeleteGames).toHaveBeenCalledWith([games[0]]);
  });

  it("UndoToast : Annuler appelle onUndo, et il se ferme seul après le délai", () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    const onDismiss = vi.fn();
    render(<UndoToast message="Partie supprimée." onUndo={onUndo} onDismiss={onDismiss} duration={5000} />);
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(document.querySelector(".undo-toast-timer")).not.toBeNull();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
