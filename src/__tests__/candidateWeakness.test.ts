import { candidateLineClasses, weakCandidateLines } from "../lib/candidateWeakness";

const line = (uci: string, scoreCp: number, mate: number | null = null) => ({ pv: [uci], scoreCp, mate });

describe("weakCandidateLines", () => {
  it("écarte une ligne nettement moins bonne que le coup joué et que la meilleure (cas +4 / +2 joué / -2)", () => {
    const lines = [line("a", 400), line("b", 200), line("c", -200)];
    expect(weakCandidateLines(lines, "b")).toEqual([false, false, true]);
  });

  it("le coup joué reste proposé même fautif ; sans lui dans la liste, rien n'est écarté", () => {
    const lines = [line("a", 400), line("b", -300)];
    expect(weakCandidateLines(lines, "b")).toEqual([false, false]);
    expect(weakCandidateLines(lines, "z")).toEqual([false, false]);
    expect(weakCandidateLines(lines, null)).toEqual([false, false]);
  });

  it("une ligne qui n'est qu'une imprécision (ou mieux) face à la meilleure n'est jamais écartée", () => {
    const lines = [line("a", 30), line("b", 20), line("c", -20), line("d", -60)];
    expect(candidateLineClasses(lines)).toEqual(["best", "excellent", "good", "inaccuracy"]);
    expect(weakCandidateLines(lines, "a")).toEqual([false, false, false, false]);
  });

  it("une ligne meilleure que le coup joué n'est pas écartée, même si c'est une erreur face à la meilleure", () => {
    const lines = [line("a", 400), line("b", 100), line("c", -400)];
    expect(candidateLineClasses(lines)[1]).toBe("mistake");
    expect(weakCandidateLines(lines, "c")).toEqual([false, false, false]);
    expect(weakCandidateLines(lines, "b")).toEqual([false, false, true]);
  });

  it("un coup moins bon que la ligne jouée mais perdant le mat est écarté ; un mat plus lent non", () => {
    const lines = [line("a", 0, 3), line("b", 0, 5), line("c", -900)];
    expect(weakCandidateLines(lines, "b")).toEqual([false, false, true]);
  });
});
