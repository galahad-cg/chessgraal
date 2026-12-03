import { describe, expect, it } from "vitest";
import { formatPawns, lifeEffect, lifeFromScore, moveDelta } from "../lib/galahadLife";

const mateIn = (n: number) => `Mat en ${n}`;
/** Mate score encoded as in the analysis: ±(100000 − 100 × distance). */
const mate = (distance: number, forWhite = true) => (forWhite ? 1 : -1) * (100000 - 100 * distance);

describe("lifeFromScore", () => {
  it("part de l'égalité et prend le point de vue du joueur suivi", () => {
    expect(lifeFromScore(0, "w").win).toBeCloseTo(50, 5);
    expect(lifeFromScore(300, "w").win).toBeGreaterThan(lifeFromScore(300, "b").win);
    expect(lifeFromScore(300, "b").pawns).toBeCloseTo(-3, 5);
  });

  it("très mal en point sans mat : critique, pas mat", () => {
    expect(lifeFromScore(-1000, "w").state).toBe("critical");
    expect(lifeFromScore(-920, "w").state).toBe("alive");
  });

  it("distingue mat annoncé et échec et mat sur l'échiquier", () => {
    expect(lifeFromScore(mate(3, false), "w")).toMatchObject({ state: "critical", mate: { in: 3 } });
    expect(lifeFromScore(mate(0, false), "w").state).toBe("mated");
    expect(lifeFromScore(mate(0, true), "w").state).toBe("won");
    expect(lifeFromScore(mate(0, true), "b").state).toBe("mated");
  });
});

describe("lifeEffect", () => {
  const level = lifeFromScore(0, "w");

  it("blesse sur une faute du joueur, avec les pions perdus", () => {
    expect(lifeEffect(level, lifeFromScore(-300, "w"), true, mateIn)).toMatchObject({ kind: "hurt", text: "-3.00" });
  });

  it("réjouit sur une faute de l'adversaire, mais pas sur son coup correct", () => {
    expect(lifeEffect(level, lifeFromScore(300, "w"), false, mateIn)).toMatchObject({ kind: "heal", text: "+3.00" });
    expect(lifeEffect(level, lifeFromScore(-20, "w"), false, mateIn)).toBeNull();
  });

  it("près des extrémités, la faute se lit en pions ; une imprécision ne fait rien", () => {
    expect(lifeEffect(lifeFromScore(-1300, "w"), lifeFromScore(-1600, "w"), true, mateIn)).toMatchObject({ kind: "hurt", text: "-3.00" });
    expect(lifeEffect(lifeFromScore(-1300, "w"), lifeFromScore(-1350, "w"), true, mateIn)).toBeNull();
  });

  it("annonce « Mat en N » quand le joueur s'expose à un mat", () => {
    expect(lifeEffect(lifeFromScore(-1300, "w"), lifeFromScore(mate(2, false), "w"), true, mateIn)).toMatchObject({ kind: "hurt", text: "Mat en 2" });
  });

  it("déclenche mat et victoire sur l'échec et mat", () => {
    expect(lifeEffect(level, lifeFromScore(mate(0, false), "w"), false, mateIn)?.kind).toBe("mated");
    expect(lifeEffect(level, lifeFromScore(mate(0, true), "w"), true, mateIn)?.kind).toBe("won");
  });

});

describe("formatPawns", () => {
  it("écrit la virgule et le vrai signe moins", () => {
    expect(formatPawns(-9.2)).toBe("-9.20");
    expect(formatPawns(1.5)).toBe("+1.50");
    expect(formatPawns(1.5, false)).toBe("1.50");
  });
});

describe("moveDelta : badge de variation", () => {
  it("ne s'affiche pas quand la partie était déjà décidée avant le coup (−8,10 → −21,65 pour les Blancs)", () => {
    const effect = lifeEffect(lifeFromScore(-810, "b"), lifeFromScore(-2165, "b"), false, mateIn);
    expect(effect).toMatchObject({ kind: "heal", text: "+13.55" });
    expect(moveDelta(effect)).toBeNull();
  });
  it("s'affiche quand l'avantage change vraiment", () => {
    expect(moveDelta(lifeEffect(lifeFromScore(0, "w"), lifeFromScore(300, "w"), false, mateIn))).toEqual({ kind: "heal", text: "+3.00" });
    expect(moveDelta(lifeEffect(lifeFromScore(800, "w"), lifeFromScore(-300, "w"), true, mateIn))).toMatchObject({ kind: "hurt" });
  });
});
