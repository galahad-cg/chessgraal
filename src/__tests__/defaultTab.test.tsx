import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { hasValidAnalysis } from "../lib/analysisStore";
import { addPgnToLibrary } from "../lib/library";

vi.mock("../lib/analysisStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/analysisStore")>()),
  hasValidAnalysis: vi.fn(() => false),
}));

const GAME = `[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0
`;

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
  vi.mocked(hasValidAnalysis).mockReturnValue(false);
});

describe("tab shown on opening", () => {
  it("is Games while the library is empty", async () => {
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/games"));
  });

  it("is Games while no game is analysed", async () => {
    addPgnToLibrary(GAME);
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/games"));
  });

  it("is Training once a game is analysed", async () => {
    addPgnToLibrary(GAME);
    vi.mocked(hasValidAnalysis).mockReturnValue(true);
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/training"));
  });

  it("is the tab of the address when there is one", async () => {
    addPgnToLibrary(GAME);
    vi.mocked(hasValidAnalysis).mockReturnValue(true);
    window.location.hash = "#/games";
    render(<App />);
    await waitFor(() => expect(document.title).toContain("Chessgraal"));
    expect(window.location.hash).toBe("#/games");
  });
});
