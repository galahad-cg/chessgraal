import { parseReminderTime, reminderBody, reminderMessage, reminderPlan } from "../lib/trainingReminder";

describe("heure du rappel d'entraînement", () => {
  it("lit HH:MM", () => {
    expect(parseReminderTime("19:00")).toEqual({ hour: 19, minute: 0 });
    expect(parseReminderTime("7:05")).toEqual({ hour: 7, minute: 5 });
  });
  it("refuse une heure invalide", () => {
    for (const bad of ["", "24:00", "12:60", "abc", "12h30"]) expect(parseReminderTime(bad)).toBeNull();
  });
});

describe("texte du rappel d'entraînement", () => {
  it("commence par le pseudo quand il existe", () => {
    expect(reminderBody("Alex")).toMatch(/^Alex, /);
    expect(reminderBody("  ")).toMatch(/^(Galahad|Train|Galahad is)/);
  });
  it("annonce la série active et celle qu'une séance prolonge", () => {
    expect(reminderBody("", 1)).toBe("1 jour de série active : une séance aujourd'hui pour la prolonger à 2 jours !");
    expect(reminderBody("Alex", 5)).toBe("Alex, 5 jours de série active : une séance aujourd'hui pour la prolonger à 6 jours !");
  });
  it("varie d'un jour à l'autre et nomme le point faible quand il est connu", () => {
    const texts = Array.from({ length: 12 }, (_, seed) => reminderBody("", 0, "Erreurs d'ouverture", seed));
    expect(new Set(texts).size).toBeGreaterThanOrEqual(6);
    expect(texts.some((text) => text.includes("erreurs d'ouverture"))).toBe(true);
    const sans = Array.from({ length: 6 }, (_, seed) => reminderBody("", 0, null, seed));
    expect(sans.some((text) => text.includes("point faible"))).toBe(false);
    expect(new Set(sans).size).toBe(3);
  });
  it("garde la série dans chaque variante quand elle est active", () => {
    for (let seed = 0; seed < 8; seed += 1) expect(reminderBody("Alex", 3, "Finales", seed)).toMatch(/3 jours/);
  });
  it("signale les textes qui nomment le point faible (le toucher lance alors une séance ciblée)", () => {
    for (let seed = 0; seed < 12; seed += 1) {
      const { body, targeted } = reminderMessage("", 0, "Erreurs d'ouverture", seed);
      expect(targeted).toBe(body.includes("erreurs d'ouverture"));
      expect(reminderMessage("", 0, null, seed).targeted).toBe(false);
    }
    expect(Array.from({ length: 12 }, (_, seed) => reminderMessage("", 0, "Finales", seed).targeted).some(Boolean)).toBe(true);
    expect(Array.from({ length: 12 }, (_, seed) => reminderMessage("", 2, "Finales", seed).targeted).some(Boolean)).toBe(true);
  });
  it("invite à lancer une série quand il n'y en a pas", () => {
    expect(reminderBody("", 0)).toContain("lancer ta série");
  });
});

describe("programme des rappels", () => {
  const noon = { hour: 12, minute: 0 };
  const morning = new Date(2026, 10, 24, 8, 0);
  const evening = new Date(2026, 10, 24, 20, 0);

  it("le matin, sans séance : le rappel du jour annonce la série, les suivants non", () => {
    const plan = reminderPlan(noon, false, 3, morning);
    expect(plan).toHaveLength(7);
    expect(plan[0]).toEqual({ at: new Date(2026, 10, 24, 12, 0), streak: 3 });
    expect(plan.slice(1).every((entry) => entry.streak === 0)).toBe(true);
  });
  it("séance déjà faite aujourd'hui : on saute le rappel du jour, celui de demain annonce la série", () => {
    const plan = reminderPlan(noon, true, 4, morning);
    expect(plan[0]).toEqual({ at: new Date(2026, 10, 25, 12, 0), streak: 4 });
    expect(plan[1].streak).toBe(0);
  });
  it("midi passé sans séance : demain, la série serait rompue, donc pas d'annonce", () => {
    const plan = reminderPlan(noon, false, 4, evening);
    expect(plan[0].at).toEqual(new Date(2026, 10, 25, 12, 0));
    expect(plan[0].streak).toBe(0);
  });
});
