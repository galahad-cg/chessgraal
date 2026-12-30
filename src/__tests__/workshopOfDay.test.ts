import { beforeEach, describe, expect, it } from "vitest";
import raw from "../data/openingLines.json";
import { buildFamilies, parseOpeningLines } from "../lib/openingBook";
import { FEATURED_FAMILIES } from "../lib/openingIdeas";
import { endgameCandidates, openingCandidates, pickOfDay, trapCandidates, workshopOfDay, type DayCandidate } from "../lib/workshopOfDay";
import { TRAPS } from "../lib/traps";

const candidate = (id: string, over: Partial<DayCandidate> = {}): DayCandidate => ({ id, learned: false, lastAt: null, lastOk: false, ...over });
const entry = (streak: number, lastAt: string, lastOk = true) => ({ streak, intervalDays: 1, dueAt: lastAt, attempts: 1, successes: 1, lapses: 0, lastAt, lastOk, lastHints: 0 as const, lastSeconds: null });
const noon = new Date(2026, 11, 30, 12);
const days = Array.from({ length: 40 }, (_, index) => `2027-01-${index}`);

describe("exercise of the day of a workshop", () => {
  beforeEach(() => localStorage.clear());

  it("draws what is not learned, never yesterday's", () => {
    const list = [candidate("a", { learned: true }), candidate("b"), candidate("c"), candidate("d")];
    expect(new Set(days.map((day) => pickOfDay(list, day, "b")))).toEqual(new Set(["c", "d"]));
  });

  it("goes back to the one played the longest ago once all are learned", () => {
    const list = [candidate("a", { learned: true, lastAt: "2026-12-20T10:00:00Z" }), candidate("b", { learned: true, lastAt: "2026-12-01T10:00:00Z" })];
    expect(pickOfDay(list, "2026-12-30", null)).toBe("b");
    expect(pickOfDay(list, "2026-12-30", "b")).toBe("a");
    expect(pickOfDay([], "2026-12-30", null)).toBeNull();
  });

  it("aims the endgames at the first level not half learned", () => {
    const list = [candidate("1a", { level: 1, learned: true }), candidate("1b", { level: 1 }), candidate("2a", { level: 2 }), candidate("2b", { level: 2 }), candidate("3a", { level: 3 })];
    expect(new Set(days.map((day) => pickOfDay(list, day, null)))).toEqual(new Set(["2a", "2b"]));
    expect(pickOfDay(list.map((one) => ({ ...one, learned: false })), "2026-12-30", "1a")).toBe("1b");
    expect(pickOfDay(list.map((one) => ({ ...one, learned: one.id !== "1b" })), "2026-12-30", null)).toBe("1b");
  });

  it("stays the same all day, with its result, and keeps the other workshops' picks", () => {
    const list = [candidate("a"), candidate("b"), candidate("c")];
    const first = workshopOfDay("trap", list, noon)!;
    expect(first.status).toBe("todo");
    workshopOfDay("opening", [candidate("x")], noon);
    const played = (lastOk: boolean) => list.map((one) => (one.id === first.id ? { ...one, learned: true, lastAt: noon.toISOString(), lastOk } : one));
    expect(workshopOfDay("trap", played(true), noon)).toEqual({ id: first.id, status: "solved" });
    expect(workshopOfDay("trap", played(false), noon)).toEqual({ id: first.id, status: "failed" });
    expect(workshopOfDay("trap", list, new Date(2026, 11, 31, 12))!.id).not.toBe(first.id);
  });

  it("reads the tracking of each workshop", () => {
    const at = noon.toISOString();
    const [family] = FEATURED_FAMILIES;
    expect(openingCandidates({ [`w|${family}|*`]: entry(2, "2026-12-01T10:00:00Z"), [`b|${family}|*`]: entry(0, at, false) })[0]).toEqual({ id: family, learned: true, lastAt: at, lastOk: false });
    expect(trapCandidates({ [TRAPS[0].id]: { clean: 1, played: 2, last: at, lastClean: false } })[0]).toEqual({ id: TRAPS[0].id, learned: false, lastAt: at, lastOk: false });
    expect(endgameCandidates([{ id: "e", level: 2 } as never], { version: 1, entries: { e: entry(2, at) }, log: [] })).toEqual([{ id: "e", level: 2, learned: true, lastAt: at, lastOk: true }]);
  });

  it("only offers openings the book knows", () => {
    const known = new Set(buildFamilies(parseOpeningLines(raw as never)).map(({ id }) => id));
    expect(FEATURED_FAMILIES.filter((id) => !known.has(id))).toEqual([]);
  });
});
