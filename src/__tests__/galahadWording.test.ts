import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { adviceTexts, type AdviceId } from "../lib/coachAdvice";
import { positionWord, scoreSentence } from "../lib/hints/reply";
import { resetPicks } from "../lib/hints/core";
import { speakableText } from "../lib/speech";

const IDS: AdviceId[] = ["castled", "develop", "center", "castle-soon", "open-file", "doubled-rooks", "seventh-rank", "outpost", "rim-knight", "king-active", "passed-pawn", "opposition", "square-rule", "lucena", "philidor", "bad-bishop", "bishop-open"];
const CP = [-900, -400, -150, -60, 0, 60, 150, 400, 900];

afterEach(() => { setActiveLanguage("fr"); resetPicks(); });

const inBoth = <T>(read: () => T): { fr: T; en: T } => {
  setActiveLanguage("fr");
  const fr = read();
  setActiveLanguage("en");
  const en = read();
  return { fr, en };
};

describe("Galahad : revue FR/EN des nouvelles phrases", () => {
  it("chaque conseil a autant de tournures en français qu'en anglais, sans doublon", () => {
    for (const id of IDS) {
      const { fr, en } = inBoth(() => adviceTexts(id));
      expect(fr.length, id).toBe(en.length);
      expect(new Set(fr).size, id).toBe(fr.length);
      expect(new Set(en).size, id).toBe(en.length);
      fr.forEach((text, i) => expect(text, `${id} ${i}`).not.toBe(en[i]));
    }
  });

  it("une phrase de conseil est courte, finit par un point et ne contient aucun chiffre moteur", () => {
    for (const language of ["fr", "en"] as const) {
      setActiveLanguage(language);
      for (const id of IDS) {
        for (const text of adviceTexts(id)) {
          expect(text, text).toMatch(/[.!]$/);
          expect(text.length, text).toBeLessThan(120);
          expect(text, text).not.toMatch(/[+-]?\d+[,.]\d|centipion|centipawn/i);
        }
      }
    }
  });

  it("la voix lit les conseils sans symbole ni barre oblique", () => {
    for (const language of ["fr", "en"] as const) {
      setActiveLanguage(language);
      for (const id of IDS) {
        for (const text of adviceTexts(id)) {
          const spoken = speakableText(text);
          expect(spoken, text).not.toMatch(/[/·—]/);
          expect(spoken.trim().length, text).toBeGreaterThan(10);
        }
      }
    }
  });

  it("la gravité se dit dans le verbe : un ou deux crans perdus « devient », trois ou plus « bascule »", () => {
    const sentence = (playedCp: number, bestCp: number) => inBoth(() => scoreSentence({ playedCp, bestCp } as Parameters<typeof scoreSentence>[0]));
    // equal → slightly worse (1 notch), equal → worse (2 notches): nothing dramatic.
    for (const [played, best] of [[-60, 0], [-150, 0]]) {
      const { fr, en } = sentence(played, best);
      expect(fr).toMatch(/elle devient/);
      expect(fr).not.toMatch(/bascule/);
      expect(en).toMatch(/it becomes/);
    }
    // winning → equal (3 notches), equal → lost (4 notches): the position tips over.
    for (const [played, best] of [[0, 400], [-400, 0], [-400, 400]]) {
      const { fr, en } = sentence(played, best);
      expect(fr).toMatch(/elle bascule et devient/);
      expect(en).toMatch(/it flips and becomes/);
    }
  });

  it("quand même le meilleur coup laissait une position moins bonne, la phrase ne le fait pas passer pour une meilleure position", () => {
    for (const [played, best] of [[-150, -60], [-400, -100], [-600, -200]]) {
      const { fr } = inBoth(() => scoreSentence({ playedCp: played, bestCp: best } as Parameters<typeof scoreSentence>[0]));
      expect(fr).toMatch(/^(Avec le meilleur coup, ta position restait|Le meilleur coup limitait les dégâts)/);
      expect(fr).not.toMatch(/donnait/);
    }
  });

  it("les mots de position et les phrases de score existent dans les deux langues, sans chiffre", () => {
    for (const cp of CP) {
      const { fr, en } = inBoth(() => positionWord(cp));
      expect(fr).not.toBe(en);
      expect(fr + en).not.toMatch(/\d/);
    }
    for (const playedCp of CP) {
      for (const bestCp of CP) {
        if (bestCp < playedCp) continue;
        const { fr, en } = inBoth(() => scoreSentence({ playedCp, bestCp } as Parameters<typeof scoreSentence>[0]));
        expect(fr, `${playedCp}/${bestCp}`).toMatch(/^(Avec le meilleur coup|Le meilleur coup)/);
        expect(en, `${playedCp}/${bestCp}`).toMatch(/^(With the best move|The best move)/);
        expect(fr + en).not.toMatch(/\d/);
        expect(speakableText(fr)).not.toMatch(/[|]{2}/);
      }
    }
  });
});
