import { beforeEach, describe, expect, it } from "vitest";
import { PAUSED_SESSION_KEY, clearPausedSession, clearPausedWorkshop, isPausedSession, loadPausedSession, loadPausedWorkshop, savePausedSession, savePausedWorkshop } from "../lib/pausedSession";

describe("pausedSession", () => {
  beforeEach(() => localStorage.removeItem(PAUSED_SESSION_KEY));

  it("garde la séance interrompue puis l'efface", () => {
    expect(loadPausedSession()).toBeNull();
    savePausedSession({ keys: ["a", "b", "c"], index: 1, flaw: "Fourchette" });
    expect(loadPausedSession()).toEqual({ keys: ["a", "b", "c"], index: 1, flaw: "Fourchette", offset: 0 });
    clearPausedSession();
    expect(loadPausedSession()).toBeNull();
  });

  it("garde le départ, le score et le nombre d'exercices déjà passés pour reprendre “6/10” et non “1/5”", () => {
    const keys = ["f", "g", "h", "i", "j"];
    const progress = { attempts: 7, successes: 5, held: 4, completed: 5 };
    savePausedSession({ keys, index: 0, flaw: null, offset: 5, startedAt: "2026-11-19T10:00:00.000Z", id: "s1", progress, seconds: 90 });
    expect(loadPausedSession()).toEqual({ keys, index: 0, flaw: null, offset: 5, startedAt: "2026-11-19T10:00:00.000Z", id: "s1", progress, seconds: 90 });
  });

  it("relit une ancienne séance interrompue (sans départ ni score) comme une séance neuve", () => {
    localStorage.setItem(PAUSED_SESSION_KEY, JSON.stringify({ keys: ["a", "b"], index: 1, flaw: null, progress: { attempts: -3 } }));
    expect(loadPausedSession()).toEqual({ keys: ["a", "b"], index: 1, flaw: null, offset: 0 });
  });

  it("ignore un stockage abîmé ou une séance sans exercice restant", () => {
    localStorage.setItem(PAUSED_SESSION_KEY, JSON.stringify({ keys: [1, 2], index: 0 }));
    expect(loadPausedSession()).toBeNull();
    localStorage.setItem(PAUSED_SESSION_KEY, JSON.stringify({ keys: ["a"], index: 1, flaw: null }));
    expect(loadPausedSession()).toBeNull();
    localStorage.setItem(PAUSED_SESSION_KEY, "pas du json");
    expect(loadPausedSession()).toBeNull();
  });

  it("keeps the workshop session apart from the mistakes one", () => {
    const moves = [{ ply: 1, fenBefore: "8/8/8/8/8/8/8/K6k w - - 0 1" }] as Parameters<typeof savePausedWorkshop>[0]["moves"];
    const progress = { attempts: 0, successes: 0, held: 0, completed: 0 };
    savePausedSession({ keys: ["a"], index: 0, flaw: null });
    savePausedWorkshop({ kind: "puzzle", moves, index: 0, offset: 0, startedAt: "2026-12-07T10:00:00.000Z", id: "w1", progress, seconds: 5 });
    expect(loadPausedWorkshop("endgame")).toBeNull();
    expect(loadPausedWorkshop("puzzle")).toMatchObject({ kind: "puzzle", moves, id: "w1" });
    clearPausedWorkshop("puzzle");
    expect(loadPausedWorkshop("puzzle")).toBeNull();
    expect(loadPausedSession()?.keys).toEqual(["a"]);
  });

  it("knows the session a launch button started, to resume it instead of asking to replace it", () => {
    const at = (...boards: string[]) => boards.map((fenBefore) => ({ ply: 1, fenBefore })) as Parameters<typeof savePausedWorkshop>[0]["moves"];
    const puzzles = { kind: "puzzle" as const, index: 0, startedAt: "2026-12-31T10:00:00.000Z", id: "w1" };
    // By theme or family.
    expect(isPausedSession({ ...puzzles, name: "Mat", moves: at("a", "b") }, { name: "Mat" })).toBe(true);
    expect(isPausedSession({ ...puzzles, name: "Mat", moves: at("a", "b") }, { name: "Fourchette" })).toBe(false);
    expect(isPausedSession({ ...puzzles, name: "Mat", moves: at("a", "b") }, {})).toBe(false);
    // Mixed session, even with one exercise left; a single exercise only answers to itself.
    expect(isPausedSession({ ...puzzles, moves: at("a", "b") }, {})).toBe(true);
    expect(isPausedSession({ ...puzzles, offset: 9, moves: at("a") }, {})).toBe(true);
    expect(isPausedSession({ ...puzzles, offset: 9, moves: at("a") }, { only: "a" })).toBe(false);
    expect(isPausedSession({ ...puzzles, moves: at("a") }, { only: "a" })).toBe(true);
    expect(isPausedSession({ ...puzzles, moves: at("a") }, { only: "b" })).toBe(false);
    expect(isPausedSession({ ...puzzles, moves: at("a") }, {})).toBe(false);
    // Mistakes: by flaw as well as by name.
    expect(isPausedSession({ keys: ["a", "b"], index: 0, flaw: "Pièce en prise" }, { flaw: "Pièce en prise" })).toBe(true);
    expect(isPausedSession({ keys: ["a", "b"], index: 0, flaw: "Pièce en prise" }, {})).toBe(false);
    expect(isPausedSession({ keys: ["a"], index: 0, flaw: null }, {})).toBe(true);
  });

  it("still reads the second tries saved by an earlier version, and drops damaged ones", () => {
    savePausedSession({ keys: ["a", "b", "c", "a"], index: 1, flaw: null, retries: [3] });
    expect(loadPausedSession()?.retries).toEqual([3]);
    localStorage.setItem(PAUSED_SESSION_KEY, JSON.stringify({ keys: ["a", "b"], index: 0, flaw: null, retries: ["x", -1] }));
    expect(loadPausedSession()).not.toHaveProperty("retries");
  });
});
