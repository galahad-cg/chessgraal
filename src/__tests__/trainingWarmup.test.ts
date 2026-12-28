import { beforeEach, expect, it, vi } from "vitest";
import { getAnalysis, saveAnalysis, type StoredAnalysis } from "../lib/analysisStore";
import { setDefaultPlayer } from "../lib/defaultPlayer";
import { addPgnToLibrary } from "../lib/library";
import { warmTraining } from "../lib/trainingWarmup";
import type { ReviewMove } from "../lib/types";

const { known, saved } = vi.hoisted(() => ({ known: {} as Record<string, Map<unknown, unknown>>, saved: [] as string[][] }));
vi.mock("../lib/moveFacts", () => ({
  moveCache: (name: string) => (known[name] = new Map()),
  restoreMoveFacts: async () => undefined,
  saveMoveFacts: (list: () => StoredAnalysis[]) => { saved.push(list().map(({ gameId }) => gameId)); },
}));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const move = (ply: number, color: "w" | "b"): ReviewMove => ({
  ply, color, san: "a3", uci: "a2a3", bestUci: "e2e4", pv: ["e2e4"], refutationUci: "e7e5", fenBefore: START,
  fenAfter: "rnbqkbnr/pppppppp/8/8/8/P7/1PPPPPPP/RNBQKBNR b KQkq - 0 1",
  evalBefore: 100, evalAfterForMover: -300, cpLoss: 400, classification: "blunder",
}) as unknown as ReviewMove;

function analysed(white: string, black: string) {
  const [game] = addPgnToLibrary(`[White "${white}"]\n[Black "${black}"]\n[Result "1-0"]\n\n1. a3 e5 1-0`);
  saveAnalysis({
    gameId: game.id, createdAt: "2026-01-01T00:00:00Z",
    review: { game: { headers: { White: white, Black: black }, moves: [{}, {}], positions: ["a", "b", "c"] }, moves: [move(1, "w"), move(2, "b")], evaluationsWhitePov: [0, 20, 30], whiteAccuracy: 90, blackAccuracy: 80 },
  } as unknown as StoredAnalysis);
  return game.id;
}

beforeEach(() => { localStorage.clear(); saved.length = 0; for (const cache of Object.values(known)) cache.clear(); setDefaultPlayer("Me"); });

it("works out the followed player's moves of the game just analysed, then keeps them", async () => {
  const id = analysed("Me", "Other");
  await warmTraining(id);
  const [mine, theirs] = getAnalysis(id)!.review.moves;
  expect(Object.keys(known).sort()).toEqual(["flaw", "punish", "themes"]);
  for (const cache of [known.themes, known.punish]) {
    expect(cache.has(mine)).toBe(true);
    expect(cache.has(theirs)).toBe(false);
  }
  expect(saved).toEqual([[id]]);
});

it("does nothing for a game deleted meanwhile", async () => {
  await warmTraining("deleted");
  expect(saved).toEqual([]);
});
