import { beforeEach, describe, expect, it } from "vitest";
import { BACKUP_KEYS } from "../lib/backup";
import { THREAT_READING_KEY, loadThreatReading, missedSignals, recordThreatAnswer, sessionHabits, sessionHabitsComment, weakestAnswer } from "../lib/threatReading";

describe("threatReading", () => {
  beforeEach(() => localStorage.clear());

  it("cumule les réponses par type et les garde dans les sauvegardes", () => {
    recordThreatAnswer("calm", true);
    recordThreatAnswer("calm", false);
    recordThreatAnswer("mate", true);
    expect(loadThreatReading()).toMatchObject({ mate: { right: 1, total: 1 }, capture: { right: 0, total: 0 }, calm: { right: 1, total: 2 } });
    expect(loadThreatReading().log.map((answer) => answer.kind)).toEqual(["calm", "calm", "mate"]);
    expect(BACKUP_KEYS).toContain(THREAT_READING_KEY);
  });

  it("reprend les totaux enregistrés sans journal, et tronque le journal mais pas les totaux", () => {
    localStorage.setItem(THREAT_READING_KEY, JSON.stringify({ mate: { right: 0, total: 0 }, capture: { right: 0, total: 0 }, calm: { right: 300, total: 300 } }));
    expect(loadThreatReading().log).toEqual([]);
    for (let index = 0; index < 205; index += 1) recordThreatAnswer("calm", true, index);
    expect(loadThreatReading().calm.total).toBe(505);
    expect(loadThreatReading().log.length).toBe(200);
    expect(loadThreatReading().log[0].at).toBe(5);
  });

  it("repart de zéro sur un stockage inattendu", () => {
    localStorage.setItem(THREAT_READING_KEY, JSON.stringify({ calm: { right: 9, total: 2 }, mate: "x", log: [{ kind: "x" }, { kind: "mate", correct: true, at: 1 }] }));
    expect(loadThreatReading()).toEqual({ mate: { right: 0, total: 0 }, capture: { right: 0, total: 0 }, calm: { right: 2, total: 2 }, weakness: { right: 0, total: 0 }, refutation: { right: 0, total: 0 }, why: { right: 0, total: 0 }, predict: { right: 0, total: 0 }, candidates: { right: 0, total: 0 }, visualize: { right: 0, total: 0 }, log: [{ kind: "mate", correct: true, at: 1 }] });
  });

  it("keeps a missed signal until it is found twice in a row", () => {
    const answer = (signal: "fork" | "pin", correct: boolean) => recordThreatAnswer("weakness", correct, 1, signal);
    const missed = () => [...missedSignals(loadThreatReading().log)];
    answer("pin", true);
    answer("fork", false);
    expect(missed()).toEqual(["fork"]);
    answer("fork", true);
    answer("fork", false);
    answer("fork", true);
    expect(missed()).toEqual(["fork"]);
    answer("fork", true);
    expect(missed()).toEqual([]);
    // A quiet position names no signal: nothing to bring back.
    recordThreatAnswer("weakness", false, 1, null);
    expect(missed()).toEqual([]);
  });

  it("ne vise rien avant 5 réponses, puis le type le moins bien lu", () => {
    const reading = { mate: { right: 0, total: 4 }, capture: { right: 3, total: 5 }, calm: { right: 1, total: 5 } };
    expect(weakestAnswer(reading)).toBe("calm");
    expect(weakestAnswer({ ...reading, calm: { right: 5, total: 5 } })).toBe("capture");
    expect(weakestAnswer({ ...reading, capture: { right: 4, total: 5 }, calm: { right: 5, total: 5 } })).toBeNull();
  });

  it("compte aussi les autres questions sous la même clé, et conseille sur la plus faible", () => {
    recordThreatAnswer("weakness", false);
    recordThreatAnswer("refutation", true);
    recordThreatAnswer("why", false);
    const reading = loadThreatReading();
    expect(reading).toMatchObject({ weakness: { right: 0, total: 1 }, refutation: { right: 1, total: 1 }, why: { right: 0, total: 1 } });
    expect(reading.log.map((answer) => answer.kind)).toEqual(["weakness", "refutation", "why"]);
    const tally = (right: number) => ({ right, total: 5 });
    const habits = { mate: tally(5), capture: tally(5), calm: tally(5), weakness: tally(4), refutation: tally(1), why: tally(3) };
    expect(weakestAnswer(habits)).toBe("refutation");
    expect(weakestAnswer({ ...habits, refutation: tally(5) })).toBe("why");
    expect(weakestAnswer({ mate: tally(5), capture: tally(4), calm: tally(5) })).toBeNull();
  });

  it("compare les réponses de la séance à celles d'avant, par habitude", () => {
    const answer = (kind: "mate" | "capture" | "refutation" | "why", correct: boolean, at: number) => ({ kind, correct, at });
    const log = [
      ...[0, 1, 2, 3, 4].map((at) => answer("refutation", at === 0, at)),
      answer("mate", true, 1), answer("why", true, 2),
      answer("refutation", true, 10), answer("refutation", true, 11), answer("capture", false, 12), answer("why", true, 13),
    ];
    expect(sessionHabits(log, 10)).toEqual([
      // Threats: the session alone (an earlier answer is not enough to compare).
      { habit: "threat", right: 0, total: 1, usual: null, direction: null },
      { habit: "refutation", right: 2, total: 2, usual: 20, direction: "better" },
      { habit: "why", right: 1, total: 1, usual: null, direction: null },
    ]);
  });

  it("Galahad salue le plus net progrès de la séance, sinon le plus net recul", () => {
    const row = (habit: "threat" | "refutation" | "why", right: number, usual: number, direction: "better" | "stable" | "worse") => ({ habit, right, total: 4, usual, direction });
    expect(sessionHabitsComment([row("threat", 3, 50, "better"), row("refutation", 4, 20, "better")])).toBe("Tu as mieux vu ses réponses à tes coups que d’habitude.");
    expect(sessionHabitsComment([row("why", 1, 80, "worse"), row("threat", 3, 75, "stable")])).toContain("Les motifs ont été plus durs à nommer");
    expect(sessionHabitsComment([row("threat", 3, 75, "stable")])).toBeNull();
  });
});
