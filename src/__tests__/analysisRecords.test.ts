import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredAnalysis } from "../lib/analysisStore";

const KEY = "chessgraal-analyses";
const db = new Map<string, string>();
const puts: string[] = [];
let refuseWrites = false;

type Range = { lower: string; upper: string };
const inRange = (range: Range) => [...db.keys()].filter((key) => key >= range.lower && key < range.upper);
vi.mock("../lib/kvStore", () => ({
  // All or nothing, like a transaction.
  idbRequest: async (mode: string, run: (store: unknown) => unknown) => {
    if (mode === "readwrite" && refuseWrites) throw new Error("QuotaExceededError");
    return run({
      get: (key: string) => db.get(key),
      getAll: (range: Range) => inRange(range).map((key) => db.get(key)),
      put: (value: string, key: string) => { puts.push(key); db.set(key, value); },
      delete: (target: string | Range) => { for (const key of typeof target === "string" ? [target] : inRange(target)) db.delete(key); },
    });
  },
}));

const entry = (gameId: string, createdAt = "2026-01-01") => ({
  gameId, createdAt,
  review: { game: { moves: [{}], positions: ["a", "b"], headers: {} }, moves: [{}], evaluationsWhitePov: [0, 20], whiteAccuracy: 90, blackAccuracy: 80 },
}) as unknown as StoredAnalysis;
const settled = () => new Promise((resolve) => setTimeout(resolve));

/** The app after a new launch: nothing in memory. */
async function launch() {
  vi.resetModules();
  const store = await import("../lib/analysisStore");
  await store.initAnalysisStore();
  return { ...store, ids: () => store.loadAnalyses().map(({ gameId }) => gameId) };
}

beforeEach(() => {
  db.clear(); puts.length = 0; refuseWrites = false; localStorage.clear();
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("IDBKeyRange", { bound: (lower: string, upper: string) => ({ lower, upper }) });
});
afterEach(() => vi.unstubAllGlobals());

describe("analyses in IndexedDB, one record per game", () => {
  it("moves in the single list of older versions, without losing or reordering anything", async () => {
    db.set(KEY, JSON.stringify([entry("c", "2026-03-03"), entry("b", "2026-02-02"), entry("a")]));
    expect((await launch()).ids()).toEqual(["c", "b", "a"]);
    expect([...db.keys()].sort()).toEqual([`${KEY}/a`, `${KEY}/b`, `${KEY}/c`]);
    puts.length = 0;
    expect((await launch()).ids()).toEqual(["c", "b", "a"]);
    expect(puts).toEqual([]);
  });

  it("keeps the old list when it cannot be moved, and moves it at a later launch", async () => {
    const list = JSON.stringify([entry("a")]);
    db.set(KEY, list);
    refuseWrites = true;
    expect((await launch()).ids()).toEqual(["a"]);
    expect(db.get(KEY)).toBe(list);
    refuseWrites = false;
    expect((await launch()).ids()).toEqual(["a"]);
    expect([...db.keys()]).toEqual([`${KEY}/a`]);
  });

  it("saving a game writes that game alone, removing one erases it alone", async () => {
    const app = await launch();
    app.saveAnalysis(entry("a"));
    app.saveAnalysis(entry("b", "2026-02-02"));
    app.saveAnalysis(entry("a", "2026-03-03"));
    await settled();
    expect(puts).toEqual([`${KEY}/a`, `${KEY}/b`, `${KEY}/a`]);
    expect(app.ids()).toEqual(["a", "b"]);
    app.removeAnalyses(["a", "unknown"]);
    await settled();
    expect((await launch()).ids()).toEqual(["b"]);
  });

  it("a refused write waits in localStorage and comes back at the next launch, unless analysed again since", async () => {
    const app = await launch();
    app.saveAnalysis(entry("a"));
    await settled();
    refuseWrites = true;
    app.saveAnalysis(entry("b", "2026-02-02"));
    app.saveAnalysis(entry("c", "2026-02-03"));
    await settled();
    refuseWrites = false;
    app.saveAnalysis(entry("c", "2026-04-04"));
    await settled();
    const next = await launch();
    expect(next.ids()).toEqual(["c", "b", "a"]);
    expect(next.getAnalysis("c")?.createdAt).toBe("2026-04-04");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(db.size).toBe(3);
  });

  it("a restored backup replaces everything; refused, it changes nothing", async () => {
    const app = await launch();
    app.saveAnalysis(entry("a"));
    app.saveAnalysis(entry("b"));
    await settled();
    const backup = app.exportRawAnalyses()!;
    expect(JSON.parse(backup)).toHaveLength(2);
    refuseWrites = true;
    await expect(app.importRawAnalyses(JSON.stringify([entry("z")]))).rejects.toThrow();
    expect(app.ids()).toEqual(["b", "a"]);
    refuseWrites = false;
    await app.importRawAnalyses(JSON.stringify([entry("z")]));
    expect(app.ids()).toEqual(["z"]);
    expect((await launch()).ids()).toEqual(["z"]);
    await app.importRawAnalyses(backup);
    expect((await launch()).ids().sort()).toEqual(["a", "b"]);
  });

  it("erasing the data leaves nothing", async () => {
    const app = await launch();
    app.saveAnalysis(entry("a"));
    await settled();
    await app.clearAnalyses();
    expect(app.ids()).toEqual([]);
    expect(db.size).toBe(0);
  });
});
