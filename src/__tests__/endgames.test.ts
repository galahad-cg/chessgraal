import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/endgames.json";
import {
  ENDGAME_FAMILIES,
  dueEndgameCount,
  emptyEndgameState,
  endgameStatus,
  endgameDrawReason,
  endgameToMove,
  keepsEndgameGoal,
  parseEndgameState,
  pickEndgames,
  recordEndgameResult,
  repetitionKey,
  type EndgameDrill,
} from "../lib/endgames";

const drills = data as EndgameDrill[];
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 0, 1);
const good = { ok: true, hints: 0, solutionShown: false, seconds: 5 };

describe("banque de finales", () => {
  it("ne contient que des positions légales dont la ligne se rejoue", () => {
    expect(drills.length).toBeGreaterThanOrEqual(10);
    expect(new Set(drills.map((drill) => drill.id)).size).toBe(drills.length);
    for (const drill of drills) {
      expect(ENDGAME_FAMILIES.map((family) => family.id)).toContain(drill.family);
      const chess = new Chess(drill.fen);
      expect(chess.isGameOver(), drill.id).toBe(false);
      for (const uci of drill.pv) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    }
  });

  it("annonce un objectif cohérent avec l'évaluation du moteur", () => {
    for (const drill of drills) {
      if (drill.goal === "win") expect(drill.cp, drill.id).toBeGreaterThanOrEqual(300);
      else expect(Math.abs(drill.cp), drill.id).toBeLessThanOrEqual(40);
    }
  });

  it("transforme une finale en exercice jouable, sans coup fautif ni suivi de partie", () => {
    const move = endgameToMove(drills[0])!;
    expect(move.fenBefore).toBe(drills[0].fen);
    expect(move.bestUci).toBe(drills[0].pv[0]);
    expect(move.uci).toBe(`endgame-${drills[0].id}`);
    expect(move.endgame).toMatchObject({ id: drills[0].id, goal: drills[0].goal });
    expect(move.color).toBe(drills[0].fen.split(" ")[1]);
  });
});

describe("suivi des finales", () => {
  it("planifie la révision d'une finale réussie, puis la juge acquise après deux réussites", () => {
    const drill = drills[0];
    let state = recordEndgameResult(emptyEndgameState(), drill, good, NOW);
    expect(endgameStatus(state, drill.id, NOW)).toBe("due");
    state = recordEndgameResult(state, drill, good, NOW + DAY);
    expect(endgameStatus(state, drill.id, NOW + DAY)).toBe("solid");
    expect(endgameStatus(state, drill.id, NOW + 400 * DAY)).toBe("due");
    expect(state.log).toHaveLength(2);
  });

  it("ne compte pas comme réussie une solution montrée", () => {
    const state = recordEndgameResult(emptyEndgameState(), drills[0], { ...good, solutionShown: true }, NOW);
    expect(state.log[0].ok).toBe(false);
  });

  it("brings a missed endgame back in the next session, among the new ones by level, never first", () => {
    const failed = recordEndgameResult(emptyEndgameState(), drills[3], { ...good, ok: false }, NOW);
    const picked = pickEndgames(drills, failed, { count: 4, now: NOW + 60000, random: () => 0 });
    expect(picked).toHaveLength(4);
    expect(picked[1].id).toBe(drills[3].id);
    const fresh = picked.filter((_, place) => place !== 1);
    expect(fresh.every((drill) => drill.id !== drills[3].id)).toBe(true);
    expect(fresh.map((drill) => drill.level)).toEqual([...fresh.map((drill) => drill.level)].sort());
    expect(dueEndgameCount(failed, drills, NOW + DAY)).toBe(1);
  });

  it("limite une séance à une famille quand on la choisit", () => {
    const picked = pickEndgames(drills, emptyEndgameState(), { family: "tours", count: 10 });
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.every((drill) => drill.family === "tours")).toBe(true);
  });

  it("ignore un état enregistré au mauvais format", () => {
    expect(parseEndgameState(null)).toEqual(emptyEndgameState());
    expect(parseEndgameState({ version: 2, entries: {}, log: [] })).toEqual(emptyEndgameState());
    const parsed = parseEndgameState({ version: 1, entries: {}, log: [{ id: "x", family: "pions", ok: true, at: "2026-01-01" }, { nope: 1 }] });
    expect(parsed.log).toHaveLength(1);
  });
});

describe("finale jouée jusqu'au bout", () => {
  // The evaluation is that of the defender, to move after the player's move.
  it("garde la victoire tant que l'avantage reste net ou qu'un mat se profile", () => {
    expect(keepsEndgameGoal("win", { scoreCp: -450, mate: null })).toBe(true);
    expect(keepsEndgameGoal("win", { scoreCp: -120, mate: null })).toBe(false);
    expect(keepsEndgameGoal("win", { scoreCp: -100000, mate: -7 })).toBe(true);
    expect(keepsEndgameGoal("win", { scoreCp: 100000, mate: 3 })).toBe(false);
  });
  it("garde la nulle tant qu'on n'est pas nettement moins bien", () => {
    expect(keepsEndgameGoal("draw", { scoreCp: 0, mate: null })).toBe(true);
    expect(keepsEndgameGoal("draw", { scoreCp: 120, mate: null })).toBe(true);
    expect(keepsEndgameGoal("draw", { scoreCp: 400, mate: null })).toBe(false);
  });
  it("reconnaît la nulle sur l'échiquier : pat, matériel insuffisant, triple répétition, 50 coups", () => {
    expect(endgameDrawReason(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), 1)).toBe("stalemate");
    expect(endgameDrawReason(new Chess("8/8/4k3/8/8/3K4/8/8 w - - 0 1"), 1)).toBe("material");
    expect(endgameDrawReason(new Chess("8/8/4k3/8/8/3K4/3R4/8 w - - 0 1"), 3)).toBe("repetition");
    expect(endgameDrawReason(new Chess("8/8/4k3/8/8/3K4/3R4/8 w - - 100 80"), 1)).toBe("fifty");
    expect(endgameDrawReason(new Chess("8/8/4k3/8/8/3K4/3R4/8 w - - 12 80"), 2)).toBeNull();
  });
  it("compte une position répétée sans tenir compte des compteurs de coups", () => {
    expect(repetitionKey("8/8/4k3/8/8/3K4/3R4/8 w - - 12 80")).toBe(repetitionKey("8/8/4k3/8/8/3K4/3R4/8 w - - 16 82"));
  });
});
