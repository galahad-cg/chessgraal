import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { addPgnToLibrary, loadLibrary } from "../lib/library";
import { reviewPgn } from "../lib/review";

// The engine is not the object of the test: each analysis fails right away, which is enough to see the series start.
vi.mock("../lib/review", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/review")>()),
  reviewPgn: vi.fn(async () => { throw new Error("Moteur absent (test)."); }),
}));

const GAME_A = `[Event "A"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0
`;
const GAME_B = `[Event "B"]
[White "Carol"]
[Black "Dave"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1
`;
const TWO_GAMES = `${GAME_A}\n${GAME_B}`;

async function pasteAndAnalyze(pgn: string) {
  window.location.hash = "#/importer";
  render(<App />);
  // The paste area is folded by default.
  fireEvent.click(await screen.findByRole("button", { name: /Coller un PGN/ }));
  fireEvent.change(await screen.findByLabelText("PGN à importer"), { target: { value: pgn } });
  fireEvent.click(screen.getByRole("button", { name: /^Analyser/ }));
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(reviewPgn).mockClear();
});

describe("import de plusieurs parties collées", () => {
  it("les ajoute à la bibliothèque et les analyse en série", async () => {
    await pasteAndAnalyze(TWO_GAMES);
    await waitFor(() => expect(loadLibrary()).toHaveLength(2));
    await waitFor(() => expect(reviewPgn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(window.location.hash).toBe("#/games"));
  });

  it("annonce que les parties sont déjà présentes, sans relancer d'analyse", async () => {
    addPgnToLibrary(TWO_GAMES);
    await pasteAndAnalyze(TWO_GAMES);
    expect(await screen.findByText("Ces parties sont déjà importées.")).toBeInTheDocument();
    expect(loadLibrary()).toHaveLength(2);
    expect(reviewPgn).not.toHaveBeenCalled();
  });
});
