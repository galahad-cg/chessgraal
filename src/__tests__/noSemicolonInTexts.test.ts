import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { fr } from "../i18n/fr";
import { en } from "../i18n/en";
import { scoreSentence } from "../lib/hints";
import { FEATURED_FAMILIES, openingIdea } from "../lib/openingIdeas";
import { TACTIC_THEMES } from "../lib/tacticThemes";
import { TRAPS } from "../lib/traps";
import { trapText } from "../lib/trapsEn";

afterEach(() => setActiveLanguage("fr"));

/** Galahad (and the app's texts) never use a semicolon: a full stop, a colon or a comma says the same thing. */
describe("Aucun point-virgule dans les textes", () => {
  it("les dictionnaires FR et EN", () => {
    expect(Object.entries(fr).filter(([, text]) => text.includes(";"))).toEqual([]);
    expect(Object.entries(en).filter(([, text]) => text.includes(";"))).toEqual([]);
  });

  it("les thèmes, ouvertures et pièges, dans les deux langues", () => {
    for (const language of ["fr", "en"] as const) {
      setActiveLanguage(language);
      const texts = [
        ...TACTIC_THEMES.map((theme) => theme.idea),
        ...FEATURED_FAMILIES.map((family) => openingIdea(family) ?? ""),
        ...TRAPS.flatMap((trap) => { const t = trapText(trap); return [t.idea, t.defence, ...(trap.parades ?? []).map((parade) => parade.note)]; }),
      ];
      expect(texts.filter((text) => text.includes(";"))).toEqual([]);
    }
  });

  it("la phrase de bilan de l’évaluation, pour chaque écart", () => {
    for (const language of ["fr", "en"] as const) {
      setActiveLanguage(language);
      const sentences: string[] = [];
      for (const best of [-400, -150, -50, 0, 80, 200, 450]) for (const played of [-900, -400, -150, -50, 0, 80, 200]) sentences.push(scoreSentence({ bestCp: best, playedCp: played }));
      expect(sentences.filter((text) => text.includes(";"))).toEqual([]);
    }
  });

  it("les fichiers de textes écrits à la main", () => {
    const files = ["src/i18n/labels.ts", "src/lib/coachAdvice.ts", "src/lib/openingIdeas.ts", "src/lib/traps.ts", "src/lib/trapsEn.ts", "src/lib/tacticThemes.ts", "src/data/endgames.json",
      "src/components/ErrorBoundary.tsx", "src/components/LicensesNote.tsx", "src/components/training/EndgameTrainer.tsx", "src/components/training/TrapTrainer.tsx", "src/components/training/useExerciseSubmit.ts"];
    // A semicolon between two words inside a string literal (a type's “;” is outside quotes).
    const inSentence = /[\p{L}?)’'] ?; \p{L}/u;
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/).filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && (line.match(/"(?:[^"\\]|\\.)*"|`[^`]*`/g) ?? []).some((literal) => inSentence.test(literal)));
      expect({ file, lines }).toEqual({ file, lines: [] });
    }
  });
});
