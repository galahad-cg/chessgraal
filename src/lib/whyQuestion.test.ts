import { describe, expect, it } from "vitest";
import type { ReviewMove } from "./types";
import { whyQuestion } from "./whyQuestion";

const move = (fields: Partial<ReviewMove>) => ({ tacticalMotifs: [], ...fields }) as unknown as ReviewMove;

describe("whyQuestion", () => {
  it("met le motif de la solution parmi trois autres, une seule bonne réponse", () => {
    const question = whyQuestion(move({ fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"] }))!;
    expect(question.answer).toBe("Pièce en prise");
    expect(question.choices).toHaveLength(4);
    expect(question.choices.filter((choice) => choice.correct)).toEqual([{ text: "Pièce en prise", correct: true }]);
    expect(new Set(question.choices.map((choice) => choice.text)).size).toBe(4);
  });

  it("ne propose jamais en leurre un autre motif de la solution", () => {
    const question = whyQuestion(move({ fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], evalBeforeMate: 4 }))!;
    expect(question.answer).toBe("Pièce en prise");
    expect(question.choices.map((choice) => choice.text)).not.toContain("Mat");
  });

  it("demande l’enfilade quand elle accompagne une fourchette", () => {
    const question = whyQuestion(move({ fenBefore: "3r1rk1/p1p2ppp/4bn2/n5N1/1q6/5N2/PPP1QPPP/3R1RK1 b - - 0 1", bestUci: "e6c4", pv: ["e6c4"] }))!;
    expect(question.answer).toBe("Enfilade");
    expect(question.choices.map((choice) => choice.text)).not.toContain("Fourchette");
  });

  it("se tait quand le motif est déjà connu (problème choisi par thème, thème annoncé)", () => {
    const hanging = { fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"] };
    expect(whyQuestion(move({ ...hanging, puzzle: { id: "x", rating: 1300, theme: "hanging", setupUci: "" } } as Partial<ReviewMove>))).toBeNull();
    expect(whyQuestion(move(hanging), "hanging")).toBeNull();
  });

  it("ne demande rien sans motif ou devant un mat seul", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(whyQuestion(move({ fenBefore: start, bestUci: "e2e4", pv: ["e2e4"] }))).toBeNull();
    expect(whyQuestion(move({ fenBefore: start, bestUci: "e2e4", pv: ["e2e4"], evalBeforeMate: 3 }))).toBeNull();
  });
});
