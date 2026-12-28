// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LibraryPanel from "../components/library/LibraryPanel";
import type { LibraryGame } from "../lib/library";

afterEach(cleanup);

// Stored in an order that is not the displayed one (newest first).
const games: LibraryGame[] = ["2026.01.05", "2026.03.20", "2026.02.11"].map((date) => ({ id: date, date, white: "Blanc", black: "Noir", result: "1-0", pgn: "1. e4 e5 1-0" }));

describe("LibraryPanel: analyse all", () => {
  it("analyses the games from the top of the list to the bottom", () => {
    const onAnalyzeSelected = vi.fn();
    render(<LibraryPanel games={games} onAnalyze={() => {}} onAnalyzeSelected={onAnalyzeSelected} analysisBusy={false} bulkProgress={null} bulkStatus=""
      positionProgress={{ done: 0, total: 0, label: "" }} analysisError="" analyzingGameId="" onImport={() => {}} onOpenSettings={() => {}} onRemoveDuplicates={() => {}} onResetAll={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /(Analyser les|Analyse) 3|3 (parties|games)/ }));
    expect(onAnalyzeSelected.mock.calls[0][0].map((game: LibraryGame) => game.id)).toEqual(["2026.03.20", "2026.02.11", "2026.01.05"]);
  });
});
