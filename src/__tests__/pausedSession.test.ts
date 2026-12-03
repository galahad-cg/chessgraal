import { beforeEach, describe, expect, it } from "vitest";
import { PAUSED_SESSION_KEY, clearPausedSession, loadPausedSession, savePausedSession } from "../lib/pausedSession";

describe("pausedSession", () => {
  beforeEach(() => localStorage.removeItem(PAUSED_SESSION_KEY));

  it("garde la séance interrompue puis l'efface", () => {
    expect(loadPausedSession()).toBeNull();
    savePausedSession({ keys: ["a", "b", "c"], index: 1, flaw: "Fourchette" });
    expect(loadPausedSession()).toEqual({ keys: ["a", "b", "c"], index: 1, flaw: "Fourchette", offset: 0 });
    clearPausedSession();
    expect(loadPausedSession()).toBeNull();
  });

  it("garde le départ, le score et le nombre d'exercices déjà passés pour reprendre « 6/10 » et non « 1/5 »", () => {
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
});
