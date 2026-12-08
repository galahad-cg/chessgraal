import { describe, it, expect } from "vitest";
import {
  ASSISTED_INTERVAL_DAYS,
  MAX_ENTRIES,
  MAX_LOG,
  assessLevel,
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
  type AttemptLog,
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

  it("remet la série à zéro après un échec et la position revient tout de suite", () => {
    const entry = chain([clean, clean, { ...clean, ok: false }]);
    expect(entry.streak).toBe(0);
    expect(entry.intervalDays).toBe(0);
    expect(Date.parse(entry.dueAt)).toBe(NOW);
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

function log(level: Difficulty, results: Array<boolean | { ok: boolean; hints?: 0 | 1 | 2 | 3; seconds?: number | null }>): AttemptLog[] {
  return results.map((raw, index) => {
    const item = typeof raw === "boolean" ? { ok: raw } : raw;
    return {
      key: `${level}-${index}`, level, ok: item.ok, hints: item.hints ?? 0, solutionShown: false,
      seconds: item.seconds === undefined ? 10 : item.seconds, at: new Date(NOW - index * 1000).toISOString(),
    };
  });
}

describe("assessLevel", () => {
  it("part du niveau 1 sans historique et explique ce qui manque", () => {
    const assessment = assessLevel([]);
    expect(assessment.level).toBe(1);
    expect(assessment.reasons[0]).toContain("0 tentative");
  });

  it("ne monte pas après une seule bonne réponse, ni après quatre", () => {
    expect(assessLevel(log(1, [true])).level).toBe(1);
    expect(assessLevel(log(1, [true, true, true, true])).level).toBe(1);
  });

  it("monte au niveau 2 après 5 réussites autonomes", () => {
    const assessment = assessLevel(log(1, [true, true, true, true, true]));
    expect(assessment.level).toBe(2);
    expect(assessment.reasons[0]).toContain("Niveau 1 maîtrisé");
  });

  it("accepte exactement 80 % de réussites sur 5 tentatives", () => {
    expect(assessLevel(log(1, [true, true, true, true, false])).level).toBe(2);
    expect(assessLevel(log(1, [true, true, true, false, false])).level).toBe(1);
  });

  it("ne compte pas comme maîtrise les réussites obtenues avec indice de motif ou de variante", () => {
    const helped = log(1, [true, true, true, true, true].map(() => ({ ok: true, hints: 2 as const })));
    expect(assessLevel(helped).level).toBe(1);
    const light = log(1, [true, true, true, true, true].map(() => ({ ok: true, hints: 1 as const })));
    expect(assessLevel(light).level).toBe(2);
  });

  it("tient compte du temps de réflexion médian", () => {
    const slow = log(1, [true, true, true, true, true].map(() => ({ ok: true, seconds: 60 })));
    const assessment = assessLevel(slow);
    expect(assessment.level).toBe(1);
    expect(assessment.reasons[0]).toContain("laborieuses");
    const unmeasured = log(1, [true, true, true, true, true].map(() => ({ ok: true, seconds: null })));
    expect(assessLevel(unmeasured).level).toBe(2);
  });

  it("n'examine que les 8 tentatives les plus récentes d'un niveau", () => {
    expect(assessLevel(log(1, [...Array(8).fill(true), false, false])).level).toBe(2);
  });

  it("monte jusqu'au niveau 3 quand les niveaux 1 et 2 sont maîtrisés", () => {
    const both = [...log(2, Array(5).fill(true)), ...log(1, Array(5).fill(true))];
    expect(assessLevel(both).level).toBe(3);
  });

  it("redescend quand le niveau atteint est trop difficile", () => {
    const struggling = [...log(2, [false, false, false, false, true]), ...log(1, Array(5).fill(true))];
    const assessment = assessLevel(struggling);
    expect(assessment.level).toBe(1);
    expect(assessment.reasons.join(" ")).toContain("trop difficile");
  });

  it("conserve le niveau atteint tant que les échecs sont peu nombreux", () => {
    const fine = [...log(2, [true, false, true, false, false]), ...log(1, Array(5).fill(true))];
    expect(assessLevel(fine).level).toBe(2);
  });

  it("expose les statistiques par niveau", () => {
    const assessment = assessLevel(log(1, [{ ok: true, seconds: 10 }, { ok: true, seconds: 20 }, { ok: false }]));
    expect(assessment.perLevel[1].attempts).toBe(3);
    expect(assessment.perLevel[1].autonomousRate).toBeCloseTo(2 / 3, 5);
    expect(assessment.perLevel[1].medianSeconds).toBe(15);
    expect(assessment.perLevel[3].autonomousRate).toBeNull();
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

  it("ordonne la session du plus facile au plus difficile", () => {
    const { picks } = buildAdaptiveSession(candidates(30), 2, NOW, 10, seeded(6));
    const levels = picks.map((item) => item.difficulty);
    expect(levels).toEqual([...levels].sort((first, second) => first - second));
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
