import { act, renderHook, waitFor } from "@testing-library/react";
import { Chess } from "chess.js";
import { clearSessionLines, useCandidateLines } from "../hooks/useCandidateLines";
import type { EngineEval } from "../lib/types";

const START = new Chess().fen();
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const FOOL_BEFORE_MATE = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";

const ev = (scoreCp: number, pv: string[]): EngineEval => ({ scoreCp, mate: null, depth: 10, pv });

let multiPv: EngineEval[] = [];
let multiPvCalls = 0;
let scoreAfter: (fen: string) => EngineEval = () => ev(0, []);
/** Reports a search still running makes, one by one, and the gate that holds its final verdict. */
let reports: EngineEval[][] = [];
let gate: Promise<void> = Promise.resolve();

vi.mock("../lib/enginePool", () => {
  const fakeEngine = () => ({
    evaluateMultiPV: async (_fen: string, _depth: number, _count: number, _budget: number, onProgress?: (lines: EngineEval[]) => void) => {
      multiPvCalls += 1;
      for (const report of reports) { onProgress?.(report); await Promise.resolve(); }
      await gate;
      return multiPv;
    },
    evaluate: async (fen: string) => scoreAfter(fen),
    release() {},
  });
  return { acquireEngine: fakeEngine, acquireArrowEngine: fakeEngine };
});

async function openLine(fen: string) {
  const hook = renderHook(() => useCandidateLines({ fen, depth: 10, enabled: true, resetKey: fen }));
  await waitFor(() => expect(hook.result.current.lines.length).toBeGreaterThan(0));
  return hook;
}

beforeEach(() => {
  clearSessionLines();
  multiPvCalls = 0;
  reports = [];
  gate = Promise.resolve();
});

describe("useCandidateLines : retour sur un onglet", () => {
  it("reprend les variantes déjà calculées, sans relancer le moteur", async () => {
    multiPv = [ev(20, ["e2e4", "e7e5"])];
    const first = await openLine(START);
    first.unmount();
    const again = renderHook(() => useCandidateLines({ fen: START, depth: 10, enabled: true, resetKey: START }));
    expect(again.result.current.lines).toEqual(multiPv);
    expect(again.result.current.loading).toBe(false);
    expect(multiPvCalls).toBe(1);
  });

  it("recalcule à une autre profondeur", async () => {
    multiPv = [ev(20, ["e2e4", "e7e5"])];
    (await openLine(START)).unmount();
    const deeper = renderHook(() => useCandidateLines({ fen: START, depth: 12, enabled: true, resetKey: START }));
    await waitFor(() => expect(deeper.result.current.lines.length).toBeGreaterThan(0));
    expect(multiPvCalls).toBe(2);
  });
});

describe("useCandidateLines : ligne de l'analyse de la partie", () => {
  it("affiche d'abord le meilleur coup de l'analyse, puis l'ordre du calcul multi-lignes (trié par score) quand il est prêt", async () => {
    const seed = [ev(30, ["d2d4", "d7d5"])];
    multiPv = [ev(40, ["e2e4", "e7e5"]), ev(35, ["d2d4", "d7d5"]), ev(20, ["g1f3", "g8f6"])];
    const hook = renderHook(() => useCandidateLines({ fen: START, depth: 10, enabled: true, resetKey: START, seed }));
    expect(hook.result.current.lines[0].pv[0]).toBe("d2d4");
    await waitFor(() => expect(hook.result.current.lines.length).toBe(3));
    expect(hook.result.current.lines.map((line) => line.pv[0])).toEqual(["e2e4", "d2d4", "g1f3"]);
  });
});

describe("useCandidateLines : score du coup joué", () => {
  it("le coup joué garde le score de l'analyse et la liste est reclassée avec lui", async () => {
    multiPv = [ev(27, ["d2d4", "d7d5"]), ev(26, ["e2e4", "e7e5"]), ev(10, ["g1f3", "g8f6"])];
    const playedScore = { uci: "e2e4", scoreCp: 28, mate: null };
    const hook = renderHook(() => useCandidateLines({ fen: START, depth: 10, enabled: true, resetKey: START, playedScore }));
    await waitFor(() => expect(hook.result.current.lines.length).toBe(3));
    expect(hook.result.current.lines.map((line) => [line.pv[0], line.scoreCp])).toEqual([["e2e4", 28], ["d2d4", 27], ["g1f3", 10]]);
  });
});

describe("useCandidateLines : précalcul des positions voisines", () => {
  it("calcule d'avance les variantes de la position voisine, puis les affiche sans relancer le moteur", async () => {
    multiPv = [ev(20, ["e7e5", "g1f3"]), ev(10, ["c7c5"]), ev(0, ["e7e6"])];
    const first = renderHook(() => useCandidateLines({ fen: START, depth: 10, enabled: true, resetKey: START, prefetch: [AFTER_E4] }));
    await waitFor(() => expect(multiPvCalls).toBe(2));
    first.unmount();
    const next = renderHook(() => useCandidateLines({ fen: AFTER_E4, depth: 10, enabled: true, resetKey: AFTER_E4 }));
    expect(next.result.current.lines).toEqual(multiPv);
    expect(next.result.current.loading).toBe(false);
    expect(multiPvCalls).toBe(2);
  });
});

describe("useCandidateLines : verdict du demi-coup de variante", () => {
  it("juge le premier demi-coup contre la meilleure ligne et le suivant contre la position précédente", async () => {
    multiPv = [ev(20, ["e2e4", "e7e5"])];
    // After 1. e4 equality holds; after 1... e5 White wins: it is the black move that is faulty.
    scoreAfter = (fen) => (fen === AFTER_E4 ? ev(-20, ["e7e5"]) : ev(900, ["g1f3"]));
    const { result } = await openLine(START);

    act(() => result.current.showLine(0, 1));
    await waitFor(() => expect(result.current.lineMove?.classification).toBe("best"));
    expect(result.current.lineMove?.square).toBe("e4");

    act(() => result.current.showLine(0, 2));
    await waitFor(() => expect(result.current.lineMove?.classification).toBe("blunder"));
    expect(result.current.lineMove?.square).toBe("e5");
  });

  it("n'a pas de verdict sur un coup qui mate, et ne reste pas en calcul", async () => {
    multiPv = [{ scoreCp: 100000, mate: 1, depth: 10, pv: ["d8h4"] }];
    const { result } = await openLine(FOOL_BEFORE_MATE);

    act(() => result.current.showLine(0, 1));
    await waitFor(() => expect(result.current.lineMove?.calculating).toBe(false));
    expect(result.current.lineMove).toMatchObject({ square: "h4", classification: null });
    expect(result.current.whiteEval).toBeLessThan(0);
  });
});

describe("useCandidateLines : évaluation d'avance d'une longue variante", () => {
  const LONG = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5", "c2c3", "d7d6"];

  it("n'évalue que les demi-coups proches de celui affiché, puis suit la navigation", async () => {
    multiPv = [ev(20, LONG)];
    const evaluated: string[] = [];
    scoreAfter = (fen) => { evaluated.push(fen); return ev(10, ["a2a3"]); };
    const { result } = await openLine(START);

    act(() => result.current.showLine(0, 1));
    await waitFor(() => expect(result.current.lineMove?.classification).toBeDefined());
    await waitFor(() => expect(result.current.evaluating).toBeUndefined());
    expect(evaluated.length).toBeLessThan(LONG.length);
    const before = evaluated.length;

    act(() => result.current.showLine(0, 9));
    await waitFor(() => expect(result.current.lineMove?.classification).toBeDefined());
    await waitFor(() => expect(result.current.evaluating).toBeUndefined());
    expect(evaluated.length).toBeGreaterThan(before);
    expect(evaluated.length).toBeLessThan(LONG.length + 1);
    expect(result.current.lineMove?.square).toBe("c3");
  });
});

describe("useCandidateLines : variantes gardées après un rechargement", () => {
  it("relit les variantes enregistrées sans relancer le moteur", async () => {
    multiPv = [ev(20, ["e2e4", "e7e5"])];
    (await openLine(START)).unmount();
    await waitFor(() => expect(localStorage.getItem("chessgraal-candidate-lines-v1")).toContain("e2e4"), { timeout: 3000 });

    vi.resetModules();
    const reloaded = await import("../hooks/useCandidateLines");
    const calls = multiPvCalls;
    const again = renderHook(() => reloaded.useCandidateLines({ fen: START, depth: 10, enabled: true, resetKey: START }));
    expect(again.result.current.lines).toEqual(multiPv);
    expect(multiPvCalls).toBe(calls);
  });
});

describe("useCandidateLines : suite au bout d'une variante", () => {
  it("prolonge la variante ouverte et avance d'un coup, mais seulement depuis son dernier coup", async () => {
    multiPv = [ev(20, ["e2e4"]), ev(10, ["d2d4", "d7d5"])];
    const hook = await openLine(START);
    act(() => hook.result.current.showLine(0, 0));
    act(() => hook.result.current.extendLine(["e7e5"]));
    expect(hook.result.current.selectedLine?.pv).toEqual(["e2e4"]);
    act(() => hook.result.current.showLine(0, 1));
    act(() => hook.result.current.extendLine(["e7e5", "g1f3"]));
    expect(hook.result.current.selectedLine?.pv).toEqual(["e2e4", "e7e5", "g1f3"]);
    expect(hook.result.current.ply).toBe(2);
    expect(hook.result.current.lineFen).toContain("4p3/4P3");
    expect(hook.result.current.lines[1].pv).toEqual(["d2d4", "d7d5"]);
  });
});

describe("useCandidateLines : variantes d'une recherche en cours", () => {
  it("pose les lignes une seule fois, à la première profondeur assez grande, puis les change au verdict final", async () => {
    const at = (depth: number, pv: string[]): EngineEval => ({ ...ev(20, pv), depth });
    reports = [[at(12, ["a2a3"])], [at(16, ["e2e4"])], [at(20, ["d2d4"])]];
    multiPv = [at(25, ["g1f3"])];
    let release = () => {};
    gate = new Promise<void>((resolve) => { release = resolve; });
    const hook = renderHook(() => useCandidateLines({ fen: START, depth: 25, enabled: true, resetKey: START }));
    await waitFor(() => expect(hook.result.current.lines[0]?.pv[0]).toBe("e2e4"));
    // The counter follows the search, the lines do not: the report at depth 20 changed neither the arrows nor the cards.
    await waitFor(() => expect(hook.result.current.searchProgress?.depth).toBe(20));
    expect(hook.result.current.lines[0].pv[0]).toBe("e2e4");
    await act(async () => { release(); });
    await waitFor(() => expect(hook.result.current.lines[0].pv[0]).toBe("g1f3"));
    expect(hook.result.current.searchProgress).toBeUndefined();
  });
});

describe("useCandidateLines : variantes plus profondes déjà calculées", () => {
  const at = (depth: number, scoreCp: number): EngineEval => ({ scoreCp, mate: null, depth, pv: ["e2e4", "e7e5"] });
  const hookAt = (depth: number, count?: number) => renderHook(() => useCandidateLines({ fen: START, depth, enabled: true, resetKey: START, count }));

  it("sert une profondeur moindre avec les lignes déjà calculées plus profond, sans relancer le moteur", async () => {
    multiPv = [at(30, 25)];
    const deep = renderHook(() => useCandidateLines({ fen: START, depth: 30, enabled: true, resetKey: START }));
    await waitFor(() => expect(deep.result.current.lines.length).toBeGreaterThan(0));
    deep.unmount();
    const shallower = hookAt(25);
    expect(shallower.result.current.lines).toEqual(multiPv);
    expect(shallower.result.current.loading).toBe(false);
    expect(multiPvCalls).toBe(1);
  });

  it("ne sert pas des lignes qui n'ont pas atteint la profondeur demandée, même cherchées plus profond", async () => {
    // A search for depth 30 cut short by the time budget at depth 22.
    multiPv = [at(22, 25)];
    const h = renderHook(() => useCandidateLines({ fen: START, depth: 30, enabled: true, resetKey: START }));
    await waitFor(() => expect(h.result.current.lines.length).toBeGreaterThan(0));
    h.unmount();
    const request = hookAt(25);
    await waitFor(() => expect(request.result.current.lines.length).toBeGreaterThan(0));
    expect(multiPvCalls).toBe(2);
  });

  it("ne sert pas moins de lignes que demandé", async () => {
    multiPv = [at(30, 25)];
    const h = renderHook(() => useCandidateLines({ fen: START, depth: 30, enabled: true, resetKey: START }));
    await waitFor(() => expect(h.result.current.lines.length).toBeGreaterThan(0));
    h.unmount();
    const more = hookAt(25, 5);
    await waitFor(() => expect(more.result.current.lines.length).toBeGreaterThan(0));
    expect(multiPvCalls).toBe(2);
  });
});
