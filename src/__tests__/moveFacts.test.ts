import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredAnalysis } from "../lib/analysisStore";
import { moveFactsSources, moveFactsVersion } from "../../scripts/move-facts-version";

const db = new Map<string, unknown>();
vi.mock("../lib/kvStore", () => ({
  // Copies on writing and on reading, as IndexedDB does.
  idbRequest: async (_mode: string, run: (store: unknown) => unknown) => run({
    get: (key: string) => structuredClone(db.get(key)),
    put: (value: unknown, key: string) => { db.set(key, structuredClone(value)); },
    delete: (key: string) => { db.delete(key); },
  }),
}));

/** The module as after a new launch: nothing in memory, only what was kept. */
async function launch() {
  vi.resetModules();
  const facts = await import("../lib/moveFacts");
  return { ...facts, themes: facts.moveCache<string[]>("themes"), flaw: facts.moveCache<string | null>("flaw") };
}
const analysis = (gameId: string, createdAt = "2026-01-01") => ({ gameId, createdAt, review: { moves: [{}, {}] } }) as unknown as StoredAnalysis;

beforeEach(() => { db.clear(); vi.stubGlobal("indexedDB", {}); vi.stubGlobal("__MOVE_FACTS_VERSION__", "v1"); });
afterEach(() => vi.unstubAllGlobals());

describe("moveFacts", () => {
  async function keepTwoGames() {
    const app = await launch();
    const games = [analysis("a"), analysis("b")];
    await app.restoreMoveFacts(games);
    app.themes.set(games[0].review.moves[1], ["fork"]);
    app.flaw.set(games[0].review.moves[0], null);
    app.flaw.set(games[1].review.moves[0], "king");
    app.saveMoveFacts(() => games);
  }

  it("gives the moves their facts back at the next launch, “no flaw” included", async () => {
    await keepTwoGames();
    const app = await launch();
    const [a, b, added] = [analysis("a"), analysis("b"), analysis("c")];
    await app.restoreMoveFacts([a, b, added]);
    expect(app.themes.get(a.review.moves[1])).toEqual(["fork"]);
    expect(app.themes.get(a.review.moves[0])).toBeUndefined();
    expect(app.flaw.get(a.review.moves[0])).toBeNull();
    expect(app.flaw.get(b.review.moves[0])).toBe("king");
    expect(app.flaw.get(added.review.moves[0])).toBeUndefined();
  });

  it("forgets a game analysed again, and everything when the code that computes the facts changes", async () => {
    await keepTwoGames();
    const again = analysis("a", "2026-02-02");
    const app = await launch();
    await app.restoreMoveFacts([again]);
    expect(app.themes.get(again.review.moves[1])).toBeUndefined();

    vi.stubGlobal("__MOVE_FACTS_VERSION__", "v2");
    const updated = await launch();
    const b = analysis("b");
    await updated.restoreMoveFacts([b]);
    expect(updated.flaw.get(b.review.moves[0])).toBeUndefined();
  });

  it("writes only new facts, for the remaining games, and nothing in development", async () => {
    await keepTwoGames();
    const app = await launch();
    const b = analysis("b");
    await app.restoreMoveFacts([b]);
    const before = db.get("chessgraal-move-facts-v1");
    app.saveMoveFacts(() => [b]);
    expect(db.get("chessgraal-move-facts-v1")).toBe(before);
    app.themes.set(b.review.moves[1], ["pin"]);
    app.saveMoveFacts(() => [b]);
    expect(Object.keys((db.get("chessgraal-move-facts-v1") as { games: object }).games)).toEqual(["b"]);

    await app.clearMoveFacts();
    vi.stubGlobal("__MOVE_FACTS_VERSION__", "");
    app.themes.set(b.review.moves[0], ["mate"]);
    app.saveMoveFacts(() => [b]);
    expect(db.size).toBe(0);
  });

  it("the fingerprint covers the theme and flaw detection, not the translations", () => {
    const files = moveFactsSources(process.cwd()).map((file) => file.replaceAll("\\", "/"));
    for (const name of ["hints/solution.ts", "hints/reply.ts", "deflection.ts", "trappedPiece.ts", "exploration.ts"]) expect(files.some((file) => file.endsWith(`src/lib/${name}`)), name).toBe(true);
    expect(files.some((file) => file.includes("/i18n/"))).toBe(false);
    expect(moveFactsVersion(process.cwd())).toMatch(/^[0-9a-f]{16}$/);
  });
});
