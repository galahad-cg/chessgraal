import { describe, it, expect } from "vitest";
import {
  ASSISTED_INTERVAL_DAYS,
  FAILED_INTERVAL_DAYS,
  MAX_ENTRIES,
  MAX_LOG,
  buildAdaptiveSession,
  countDueReviews,
  difficultyOf,
  emptyAdaptiveState,
  isDue,
  parseAdaptiveState,
  positionKeyOf,
  recordAttempt,
  scheduleNext,
  type AdaptiveEntry,
  type AttemptOutcome,
  type Difficulty,
  type SessionCandidate,
} from "../lib/adaptive";

const NOW = Date.UTC(2026, 9, 26, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const clean: AttemptOutcome = { ok: true, hints: 0, solutionShown: false, seconds: 12 };

function chain(outcomes: AttemptOutcome[]): AdaptiveEntry {
  let entry: AdaptiveEntry | null = null;
  for (const outcome of outcomes) entry = scheduleNext(entry, outcome, NOW);
  return entry as AdaptiveEntry;
}

describe("difficultyOf", () => {
  it("classe les erreurs visibles, à corriger et à affiner", () => {
    expect(difficultyOf({ classification: "good", missedMate: true })).toBe(1);
    expect(difficultyOf({ classification: "blunder", cpLoss: 350 })).toBe(1);
    expect(difficultyOf({ classification: "blunder", cpLoss: 200 })).toBe(2);
    expect(difficultyOf({ classification: "blunder" })).toBe(2);
    expect(difficultyOf({ classification: "mistake", cpLoss: 500 })).toBe(2);
    expect(difficultyOf({ classification: "inaccuracy" })).toBe(3);
  });

  it("construit la clé de position comme la file d'entraînement", () => {
    expect(positionKeyOf({ fenBefore: "8/8/8/8/8/8/8/K6k w - - 0 1", uci: "a1a2" })).toBe("8/8/8/8/8/8/8/K6k w - - 0 1:a1a2");
  });
});

describe("scheduleNext", () => {
  it("allonge l'intervalle à chaque réussite autonome : 1, 3, 7, 14 puis 30 jours", () => {
    const intervals = [1, 2, 3, 4, 5, 6].map((count) => chain(Array(count).fill(clean)).intervalDays);
    expect(intervals).toEqual([1, 3, 7, 14, 30, 30]);
  });

  it("planifie l'échéance à partir de l'instant de la tentative", () => {
    const entry = chain([clean]);
    expect(Date.parse(entry.dueAt)).toBe(NOW + DAY);
    expect(entry.attempts).toBe(1);
    expect(entry.successes).toBe(1);
  });

  it("remet la série à zéro après un échec et la position revient le lendemain", () => {
    const entry = chain([clean, clean, { ...clean, ok: false }]);
    expect(entry.streak).toBe(0);
    expect(entry.intervalDays).toBe(FAILED_INTERVAL_DAYS);
    expect(Date.parse(entry.dueAt)).toBe(NOW + DAY);
    expect(entry.lapses).toBe(1);
    expect(entry.attempts).toBe(3);
    expect(entry.successes).toBe(2);
  });

  it("n'avance pas la série après une réussite aidée par un indice de motif ou de variante", () => {
    const entry = chain([clean, { ...clean, hints: 2 }]);
    expect(entry.streak).toBe(1);
    expect(entry.intervalDays).toBe(ASSISTED_INTERVAL_DAYS);
    expect(chain([{ ...clean, hints: 3 }]).streak).toBe(0);
  });

  it("compte l'indice de menace seul comme une réussite autonome", () => {
    expect(chain([{ ...clean, hints: 1 }]).streak).toBe(1);
  });

  it("traite la solution affichée comme un échec, même avec ok à vrai", () => {
    const entry = chain([clean, { ...clean, solutionShown: true }]);
    expect(entry.streak).toBe(0);
    expect(entry.lapses).toBe(1);
    expect(entry.lastOk).toBe(false);
    expect(entry.successes).toBe(1);
  });
});

describe("recordAttempt", () => {
  it("n'altère pas l'état d'origine et journalise la tentative en premier", () => {
    const state = emptyAdaptiveState();
    const next = recordAttempt(state, "k1", 2, clean, NOW);
    expect(Object.keys(state.entries)).toHaveLength(0);
    expect(next.entries.k1.streak).toBe(1);
    expect(next.log[0]).toEqual({ key: "k1", level: 2, ok: true, hints: 0, solutionShown: false, seconds: 12, at: new Date(NOW).toISOString() });
  });

  it("cumule les tentatives d'une même position", () => {
    let state = emptyAdaptiveState();
    state = recordAttempt(state, "k1", 1, clean, NOW);
    state = recordAttempt(state, "k1", 1, clean, NOW + 1000);
    expect(state.entries.k1.streak).toBe(2);
    expect(state.entries.k1.attempts).toBe(2);
    expect(state.log).toHaveLength(2);
  });

  it("plafonne le journal et le nombre de positions mémorisées", () => {
    let state = emptyAdaptiveState();
    for (let index = 0; index < MAX_LOG + 10; index += 1) state = recordAttempt(state, `k${index}`, 1, clean, NOW + index * 1000);
    expect(state.log).toHaveLength(MAX_LOG);
    expect(state.log[0].key).toBe(`k${MAX_LOG + 9}`);

    let big = emptyAdaptiveState();
    for (let index = 0; index < MAX_ENTRIES; index += 1) big = recordAttempt(big, `p${index}`, 1, clean, NOW + index * 1000);
    expect(Object.keys(big.entries)).toHaveLength(MAX_ENTRIES);
    big = recordAttempt(big, "nouvelle", 1, clean, NOW + MAX_ENTRIES * 1000);
    expect(Object.keys(big.entries)).toHaveLength(MAX_ENTRIES);
    expect(big.entries.p0).toBeUndefined();
    expect(big.entries.nouvelle).toBeDefined();
  });
});

describe("isDue", () => {
  it("considère une position sans historique ou à l'échéance passée comme due", () => {
    expect(isDue(null, NOW)).toBe(true);
    expect(isDue({ dueAt: new Date(NOW - 1).toISOString() }, NOW)).toBe(true);
    expect(isDue({ dueAt: new Date(NOW).toISOString() }, NOW)).toBe(true);
    expect(isDue({ dueAt: new Date(NOW + DAY).toISOString() }, NOW)).toBe(false);
    expect(isDue({ dueAt: "pas une date" }, NOW)).toBe(true);
  });
});

describe("countDueReviews", () => {
  it("compte seulement les positions travaillées dont l'échéance est atteinte", () => {
    const due = scheduleNext(null, { ...clean, ok: false }, NOW - 5 * DAY);
    const later = scheduleNext(null, clean, NOW);
    const state = { entries: { a: due, b: later } };
    expect(countDueReviews(state, NOW)).toBe(1);
    expect(countDueReviews(state, NOW + 2 * DAY)).toBe(2);
    expect(countDueReviews(emptyAdaptiveState(), NOW)).toBe(0);
  });
});

function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function candidates(count: number, patch: (index: number) => Partial<SessionCandidate> = () => ({})): SessionCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    key: `c${index}`,
    difficulty: ((index % 3) + 1) as Difficulty,
    attempted: false,
    dueAt: null,
    ...patch(index),
  }));
}

describe("buildAdaptiveSession", () => {
  it("répartit 60 % niveau actuel, 20 % inférieur, 20 % supérieur", () => {
    const { picks, mix } = buildAdaptiveSession(candidates(30), 2, NOW, 10, seeded(1));
    expect(picks).toHaveLength(10);
    expect(mix).toEqual({ review: 0, current: 6, lower: 2, higher: 2 });
    expect(picks.filter((item) => item.difficulty === 2)).toHaveLength(6);
  });

  it("n'ajoute pas de niveau inférieur au niveau 1 ni de supérieur au niveau 3", () => {
    expect(buildAdaptiveSession(candidates(30), 1, NOW, 10, seeded(2)).mix).toEqual({ review: 0, current: 8, lower: 0, higher: 2 });
    expect(buildAdaptiveSession(candidates(30), 3, NOW, 10, seeded(3)).mix).toEqual({ review: 0, current: 8, lower: 2, higher: 0 });
  });

  it("place d'abord, et au plus à 40 %, les révisions dues les plus en retard", () => {
    const pool = candidates(30, (index) =>
      index < 6 ? { attempted: true, dueAt: new Date(NOW - (index + 1) * DAY).toISOString() } : {},
    );
    const { picks, mix } = buildAdaptiveSession(pool, 2, NOW, 10, seeded(4));
    expect(mix.review).toBe(4);
    const keys = picks.map((item) => item.key);
    // The furthest behind are c5, c4, c3, c2 (oldest due dates).
    for (const key of ["c5", "c4", "c3", "c2"]) expect(keys).toContain(key);
    expect(picks).toHaveLength(10);
  });

  it("ne traite pas comme une révision une position dont l'échéance n'est pas arrivée", () => {
    const pool = candidates(12, (index) => (index < 3 ? { attempted: true, dueAt: new Date(NOW + 5 * DAY).toISOString() } : {}));
    expect(buildAdaptiveSession(pool, 2, NOW, 10, seeded(5)).mix.review).toBe(0);
  });

  it("brings back a position not due yet only when nothing else is left", () => {
    const failed = { attempted: true, dueAt: new Date(NOW + DAY).toISOString() };
    const isFailed = (item: { dueAt: string | null }) => item.dueAt !== null;
    expect(buildAdaptiveSession(candidates(13, (index) => (index < 3 ? failed : {})), 2, NOW, 10, seeded(5)).picks.filter(isFailed)).toHaveLength(0);
    expect(buildAdaptiveSession(candidates(11, (index) => (index < 3 ? failed : {})), 2, NOW, 10, seeded(5)).picks.filter(isFailed)).toHaveLength(2);
  });

  it("brings the positions missed last time back at once, the latest first, without opening on them", () => {
    const pool = candidates(30, (index) => (index < 6 ? { attempted: true, dueAt: new Date(NOW + DAY).toISOString(), failedAt: new Date(NOW - index * 60000).toISOString() } : {}));
    for (let seed = 1; seed < 20; seed += 1) {
      const { picks } = buildAdaptiveSession(pool, 2, NOW, 10, seeded(seed));
      expect(picks).toHaveLength(10);
      expect(picks.filter((item) => item.failedAt).map((item) => item.key).sort()).toEqual(["c0", "c1", "c2", "c3"]);
      expect(picks[0].failedAt).toBeUndefined();
    }
  });

  it("starts the session with the level asked, then moves away from it", () => {
    const order = (level: Difficulty) => [...new Set(buildAdaptiveSession(candidates(30), level, NOW, 10, seeded(6)).picks.map((item) => item.difficulty))];
    expect([order(1), order(2), order(3)]).toEqual([[1, 2], [2, 1, 3], [3, 2]]);
  });

  it("complète par proximité de niveau quand un groupe manque d'exercices", () => {
    const onlyHard = candidates(12, () => ({ difficulty: 3 as Difficulty }));
    const { picks, mix } = buildAdaptiveSession(onlyHard, 1, NOW, 10, seeded(7));
    expect(picks).toHaveLength(10);
    expect(mix.higher).toBe(10);
  });

  it("ne dépasse pas le nombre d'exercices disponibles et n'en répète aucun", () => {
    const { picks } = buildAdaptiveSession(candidates(4), 2, NOW, 10, seeded(8));
    expect(picks).toHaveLength(4);
    expect(new Set(picks.map((item) => item.key)).size).toBe(4);
    const big = buildAdaptiveSession(candidates(40), 2, NOW, 10, seeded(9)).picks;
    expect(new Set(big.map((item) => item.key)).size).toBe(10);
  });

  it("est reproductible avec le même générateur aléatoire", () => {
    const first = buildAdaptiveSession(candidates(30), 2, NOW, 10, seeded(10)).picks.map((item) => item.key);
    const second = buildAdaptiveSession(candidates(30), 2, NOW, 10, seeded(10)).picks.map((item) => item.key);
    expect(first).toEqual(second);
  });

  it("prend d'abord, dans chaque niveau, les positions de la question la moins réussie", () => {
    // Only two positions per level: without priority, one would come on average out of ten.
    const pool = candidates(60, (index) => ({ habit: index < 6 }));
    const { picks } = buildAdaptiveSession(pool, 2, NOW, 10, seeded(11));
    // Current level: 2 (out of 3 reserved places), lower and higher: 1 each.
    expect(picks.filter((item) => item.habit).length).toBeGreaterThanOrEqual(4);
    expect(picks).toHaveLength(10);
  });

  it("favours missed signals before the least successful question, and keeps the draw for the rest", () => {
    // Nearly every position works on the weak question; six show a missed signal, two per level.
    const pool = candidates(60, (index) => ({ habit: true, missed: index < 6 }));
    const { picks } = buildAdaptiveSession(pool, 2, NOW, 10, seeded(12));
    expect(picks.filter((item) => item.missed).length).toBeGreaterThanOrEqual(4);
    const half = candidates(60, (index) => ({ missed: index < 30 }));
    expect(buildAdaptiveSession(half, 2, NOW, 10, seeded(13)).picks.some((item) => !item.missed)).toBe(true);
  });

  it("gère un ensemble vide", () => {
    expect(buildAdaptiveSession([], 1, NOW, 10, seeded(11))).toEqual({ picks: [], mix: { review: 0, current: 0, lower: 0, higher: 0 } });
  });
});

describe("parseAdaptiveState", () => {
  it("relit un état enregistré à l'identique", () => {
    let state = emptyAdaptiveState();
    state = recordAttempt(state, "k1", 2, clean, NOW);
    state = recordAttempt(state, "k2", 1, { ...clean, ok: false }, NOW + 1000);
    expect(parseAdaptiveState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("renvoie un état vide pour un format inconnu", () => {
    expect(parseAdaptiveState(null)).toEqual(emptyAdaptiveState());
    expect(parseAdaptiveState("x")).toEqual(emptyAdaptiveState());
    expect(parseAdaptiveState({ version: 2, entries: {}, log: [] })).toEqual(emptyAdaptiveState());
  });

  it("écarte les éléments invalides sans perdre les valides", () => {
    const state = recordAttempt(emptyAdaptiveState(), "bonne", 1, clean, NOW);
    const raw = JSON.parse(JSON.stringify(state));
    raw.entries.cassee = { streak: -1 };
    raw.entries.autre = "texte";
    raw.log.push({ key: "x", level: 9, ok: true, hints: 0, at: "2026-10-26T00:00:00.000Z" });
    const parsed = parseAdaptiveState(raw);
    expect(Object.keys(parsed.entries)).toEqual(["bonne"]);
    expect(parsed.log).toHaveLength(1);
  });

  it("tronque un journal trop long", () => {
    const entry = recordAttempt(emptyAdaptiveState(), "k", 1, clean, NOW).log[0];
    const parsed = parseAdaptiveState({ version: 1, entries: {}, log: Array(MAX_LOG + 20).fill(entry) });
    expect(parsed.log).toHaveLength(MAX_LOG);
  });
});
