import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { hasEnglishLabel } from "../i18n/labels";
import { DIFFICULTY_LABELS } from "../lib/adaptive";
import { DAILY_GOAL, dailyGoalLine } from "../lib/dailyGoal";
import { ENDGAME_FAMILIES, ENDGAME_GOAL_LABELS, endgameToMove, loadEndgames } from "../lib/endgames";
import { OPPONENT_QUESTION_LINES, OPPONENT_QUESTION_LINES_EN, ENGINE_SCORE_LINE, nextQuestionLine, solutionSentence, reasonTail } from "../components/training/exerciseHelpers";
import { opponentTurn, sideToMoveLine } from "../components/training/exerciseConstants";
import { classificationName } from "../components/training/trainingSessions";
import drills from "../data/endgames.json";

afterEach(() => setActiveLanguage("fr"));

describe("Entraînement en anglais", () => {
  it("garde le français inchangé", () => {
    expect(DIFFICULTY_LABELS[1]).toBe("Erreurs visibles");
    expect(ENDGAME_GOAL_LABELS.win).toBe("Gagner");
    expect(classificationName("blunder")).toBe("Gaffe");
    expect(sideToMoveLine("w")).toBe("Trait aux Blancs.");
    expect(dailyGoalLine(DAILY_GOAL, 3)).toBe("Objectif du jour atteint · 3 jours d'affilée.");
    expect(dailyGoalLine(DAILY_GOAL - 1, 0)).toBe("Encore 1 exercice pour l'objectif du jour.");
  });

  it("traduit les libellés et l'objectif du jour", () => {
    setActiveLanguage("en");
    expect(DIFFICULTY_LABELS[2]).toBe("Mistakes to fix");
    expect(ENDGAME_GOAL_LABELS.draw).toBe("Draw");
    expect(classificationName("missed-mate")).toBe("Missed mate in one");
    expect(opponentTurn()).toBe("Your opponent is playing…");
    expect(dailyGoalLine(DAILY_GOAL, 1)).toBe("Daily goal reached.");
    expect(dailyGoalLine(DAILY_GOAL - 3, 2)).toBe("3 more exercises to reach the daily goal · 2 days in a row.");
  });

  it("reconnaît la ligne de score dans les deux langues", () => {
    expect(ENGINE_SCORE_LINE.test("Texte.\nAvec le meilleur coup, ta position pouvait être égale. Ici, elle devient moins bonne.")).toBe(true);
    expect(ENGINE_SCORE_LINE.test("Text.\nThe best move would have left your position equal. Here it becomes worse.")).toBe(true);
  });

  it("pose une question d'adversaire dans la langue active", () => {
    setActiveLanguage("en");
    expect(OPPONENT_QUESTION_LINES_EN).toContain(nextQuestionLine());
    setActiveLanguage("fr");
    expect(OPPONENT_QUESTION_LINES).toContain(nextQuestionLine());
  });

  it("formule la solution à partir d'une explication anglaise", () => {
    setActiveLanguage("en");
    expect(solutionSentence("Qc6: wins a pawn.")).toMatch(/^Qc6\./);
  });

  it("traduit les familles et chaque finale de la banque", async () => {
    for (const { label, intro } of ENDGAME_FAMILIES) {
      expect(hasEnglishLabel(label)).toBe(true);
      expect(hasEnglishLabel(intro)).toBe(true);
    }
    for (const drill of drills as { title: string; idea: string }[]) {
      expect(hasEnglishLabel(drill.title), drill.title).toBe(true);
      expect(hasEnglishLabel(drill.idea), drill.idea).toBe(true);
    }
    setActiveLanguage("en");
    const bank = await loadEndgames();
    expect(bank[0].title).toBe("Reach the 6th rank");
    expect(endgameToMove(bank[0])?.endgame?.title).toBe("Reach the 6th rank");
  });
});

describe("Phrase de raisons en anglais", () => {
  it("relie les raisons par “and”, pas par “et”", () => {
    setActiveLanguage("en");
    const tail = reasonTail("Rf4+: threatens their rook ; puts the king to safety.");
    expect(tail).toBe(" It threatens their rook and puts the king to safety.");
  });
});
