import { describe, expect, it, vi } from "vitest";
import { completeMatePv, matePlies, matePvIsShort } from "../lib/matePv";
import { withoutRepeatedMotif } from "../components/PositionCoach";
import type { EngineEval } from "../lib/types";

const FEN = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"; // Ra8# in one move
const line = (mate: number | null, pv: string[]): EngineEval => ({ scoreCp: 0, mate, depth: 10, pv });
const engineReturning = (pv: string[]) => ({ evaluateMultiPV: vi.fn(async () => [line(1, pv)]) });

describe("matePlies", () => {
  it("compte les demi-coups jusqu'au mat, pour le camp qui mate comme pour celui qui est maté", () => {
    expect(matePlies(1)).toBe(1);
    expect(matePlies(15)).toBe(29);
    expect(matePlies(-2)).toBe(4);
  });
});

describe("prolongement d'une ligne de mat coupée", () => {
  it("reconnaît une ligne trop courte pour son mat, pas une ligne complète ni sans mat", () => {
    expect(matePvIsShort(FEN, line(1, []))).toBe(true);
    expect(matePvIsShort(FEN, line(1, ["a1a8"]))).toBe(false);
    expect(matePvIsShort(FEN, line(null, []))).toBe(false);
  });

  it("demande la suite au moteur jusqu'au mat", async () => {
    const engine = engineReturning(["a1a8"]);
    const full = await completeMatePv(engine, FEN, line(1, []));
    expect(full.pv).toEqual(["a1a8"]);
    expect(engine.evaluateMultiPV).toHaveBeenCalledTimes(1);
  });

  it("s'arrête quand le moteur ne propose plus rien (pas de boucle infinie)", async () => {
    const engine = { evaluateMultiPV: vi.fn(async () => [] as EngineEval[]) };
    const result = line(1, []);
    expect(await completeMatePv(engine, FEN, result)).toBe(result);
    expect(engine.evaluateMultiPV).toHaveBeenCalledTimes(1);
  });

  it("rend telle quelle une ligne déjà complète", async () => {
    const engine = engineReturning(["a1a8"]);
    const result = line(1, ["a1a8"]);
    expect(await completeMatePv(engine, FEN, result)).toBe(result);
    expect(engine.evaluateMultiPV).not.toHaveBeenCalled();
  });
});

describe("withoutRepeatedMotif", () => {
  const said = "Cb6 : menace ta dame d5. Attaque à la découverte possible.";
  it("ne redit pas le thème déjà dit pour le coup joué", () => {
    expect(withoutRepeatedMotif("Cc5 : attaque à la découverte possible. Met son pion b7 à l'abri de ta dame.", said)).toBe("Cc5. Met son pion b7 à l'abri de ta dame.");
  });
  it("garde un thème différent", () => {
    const text = "Cc5 : fourchette possible. Met son pion à l'abri.";
    expect(withoutRepeatedMotif(text, said)).toBe(text);
  });
  it("ne redit pas une phrase entière déjà dite : le meilleur coup se réduit à son nom", () => {
    expect(withoutRepeatedMotif("Fg3 : met son fou à l'abri de ton pion.", "Met son fou à l'abri de ton pion.")).toBe("Fg3.");
    expect(withoutRepeatedMotif("Fg3 : met son fou à l'abri de ton pion. Menace la tour.", "Met son fou à l'abri de ton pion.")).toBe("Fg3. Menace la tour.");
    expect(withoutRepeatedMotif("Fg3 : menace la tour.", "Met son fou à l'abri de ton pion.")).toBe("Fg3 : menace la tour.");
  });
  it("traite aussi la forme anglaise", () => {
    expect(withoutRepeatedMotif("Nc5: possible discovered attack. Saves the pawn.", "Nb6: threatens your queen. Possible discovered attack.")).toBe("Nc5. Saves the pawn.");
  });
});
