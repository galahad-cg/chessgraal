import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { playedSpeech, type PositionCoachInfo } from "../components/PositionCoach";
import { fetchLichessRange } from "../lib/lichess";
import { TRAPS } from "../lib/traps";
import { trapText } from "../lib/trapsEn";
import { dayLabel, formatCadence, formatEnding, monthKey, monthLabel, outcomeLabel, recordLetters } from "../lib/gameSummary";
import { restoreBackup } from "../lib/backup";

afterEach(() => setActiveLanguage("fr"));

const info = { index: 0, step: 1, opponentMoves: false, playedByOpponent: false, mateIn: null, playedText: "Bg5: threatens their queen d8.", gapText: "Best move: Rf1, protects the pawn on f2.", first: "Nxf2 to capture a pawn", reply: null, moveUci: null, replyUci: null, marks: [], verdict: "mistake", verdictUci: null } as unknown as PositionCoachInfo;

describe("Libellés restants en anglais", () => {
  it("la riposte et le meilleur coup sont annoncés en anglais", () => {
    setActiveLanguage("en");
    const [, tail] = playedSpeech(info);
    expect(tail).toContain("But the opponent can reply: Nxf2");
    expect(tail).toContain("Best move: Rf1");
    expect(tail).not.toMatch(/Mais|Meilleur/);
  });

  it("garde le français inchangé", () => {
    const [, tail] = playedSpeech({ ...info, gapText: "Meilleur coup : Tf1." } as PositionCoachInfo);
    expect(tail).toContain("Mais l’adversaire peut répondre : ");
    expect(tail).toContain("Meilleur coup : Tf1");
  });

  it("une riposte tranquille sans motif n'est pas annoncée : le meilleur coup suffit", () => {
    const [, tail] = playedSpeech({ ...info, first: "a3.", gapText: "Meilleur coup : Dxa5." } as PositionCoachInfo);
    expect(tail).not.toContain("répondre");
    expect(tail).toContain("Meilleur coup : Dxa5");
  });

  it("traduit les erreurs d'import", async () => {
    setActiveLanguage("en");
    await expect(fetchLichessRange("!", "2024-01-01", "2024-02-01")).rejects.toThrow("Invalid Lichess username.");
  });

  it("les pièges ont un texte anglais complet, le français reste inchangé", () => {
    setActiveLanguage("en");
    for (const trap of TRAPS) {
      const text = trapText(trap);
      expect(text.name, trap.id).not.toBe(trap.name);
      expect(text.idea, trap.id).not.toBe(trap.idea);
      expect(text.defence, trap.id).not.toBe(trap.defence);
    }
    setActiveLanguage("fr");
    expect(trapText(TRAPS[0]).name).toBe(TRAPS[0].name);
  });

  it("la bibliothèque parle anglais (résultat, fin de partie, cadence, dates), la clé des mois reste française", () => {
    setActiveLanguage("en");
    expect(outcomeLabel("win")).toBe("Win");
    expect(recordLetters()).toEqual({ win: "W", loss: "L", draw: "D" });
    expect(formatEnding("Game won by resignation")).toBe("Resignation");
    expect(formatCadence("450+5")).toBe("7.5+5");
    expect(monthLabel("2026.10.03")).toBe("October 2026");
    expect(dayLabel("2026.10.03", true)).toMatch(/3 Oct 2026/);
    expect(monthKey("2026.10.03")).toBe("Octobre 2026");
    setActiveLanguage("fr");
    expect(outcomeLabel("loss")).toBe("Défaite");
    expect(formatCadence("450+5")).toBe("7.5+5");
    expect(monthLabel("2026.10.03")).toBe("Octobre 2026");
  });

  it("traduit les erreurs de restauration", async () => {
    setActiveLanguage("en");
    await expect(restoreBackup("pas du json")).rejects.toThrow("This file is not a valid Chessgraal backup.");
  });
});
