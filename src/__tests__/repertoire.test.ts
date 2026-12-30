import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { scheduleNext } from "../lib/adaptive";
import {
  buildRepertoire,
  emptyRepertoireState,
  groupByOpening,
  parseRepertoireState,
  pickRepertoire,
  recordRepertoireResult,
  repertoireStatus,
  repertoireToMove,
  summarizeRepertoire,
  type RepertoireColor,
  type RepertoireGame,
} from "../lib/repertoire";
import type { ReviewMove } from "../lib/types";

const NOW = Date.parse("2026-11-10T12:00:00Z");
const DAY = 86_400_000;

function game(color: RepertoireColor, sans: string[], extra: { loss?: Record<number, number>; best?: Record<number, { uci: string; san: string }> } = {}): RepertoireGame {
  const chess = new Chess();
  const moves: ReviewMove[] = sans.map((text, index) => {
    const fenBefore = chess.fen();
    const played = chess.move(text);
    return {
      ply: index + 1,
      moveNumber: Math.floor(index / 2) + 1,
      color: played.color,
      san: played.san,
      uci: `${played.from}${played.to}${played.promotion ?? ""}`,
      fenBefore,
      fenAfter: chess.fen(),
      evalBefore: 0,
      evalAfterForMover: 0,
      cpLoss: extra.loss?.[index] ?? 0,
      classification: "good",
      bestUci: extra.best?.[index]?.uci,
      bestSan: extra.best?.[index]?.san,
      pv: [],
      tacticalMotifs: [],
    };
  });
  return { color, moves };
}

const ITALIAN = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"];
const SPANISH = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"];

describe("buildRepertoire", () => {
  it("ignore une position vue dans une seule partie", () => {
    expect(buildRepertoire([game("w", ITALIAN)], "w")).toEqual([]);
  });

  it("garde les positions du joueur reprises par au moins deux parties, dans l'ordre de la partie", () => {
    const lines = buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w");
    expect(lines.map((line) => line.moveNumber)).toEqual([1, 2, 3]);
    expect(lines[0].setupUci).toBeNull();
    expect(lines[1].setupUci).toBe("e7e5");
    expect(lines.every((line) => line.color === "w" && line.id.startsWith("w:"))).toBe(true);
  });

  it("construit la ligne : ton coup, la réponse fréquente, ton coup suivant, et finit par un coup à toi", () => {
    const [first] = buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w");
    expect(first.pv).toEqual(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"]);
    expect(first.pv.length % 2).toBe(1);
  });

  it("toute ligne se rejoue légalement depuis sa position", () => {
    for (const line of buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w")) {
      const chess = new Chess(line.fen);
      for (const uci of line.pv) expect(() => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })).not.toThrow();
    }
  });

  it("choisit le coup le plus joué et signale les autres", () => {
    const lines = buildRepertoire([game("w", ITALIAN), game("w", ITALIAN), game("w", SPANISH)], "w");
    const third = lines.find((line) => line.moveNumber === 3)!;
    expect(third.pv[0]).toBe("f1c4");
    expect(third.note).toBe("Ici tu as aussi joué Bb5.");
    expect(third.games).toBe(3);
  });

  it("à égalité, préfère le coup qui perd le moins", () => {
    const costly = game("w", ITALIAN, { loss: { 4: 60 } });
    const cheap = game("w", SPANISH, { loss: { 4: 5 } });
    const third = buildRepertoire([costly, cheap], "w").find((line) => line.moveNumber === 3)!;
    expect(third.pv[0]).toBe("f1b5");
  });

  it("écarte la position quand ton coup habituel perd nettement (pas de mauvaise habitude à rejouer)", () => {
    const best = { 4: { uci: "f1b5", san: "Bb5" } };
    const games = [game("w", ITALIAN, { loss: { 4: 150 }, best }), game("w", ITALIAN, { loss: { 4: 130 }, best })];
    const lines = buildRepertoire(games, "w");
    expect(lines.find((line) => line.moveNumber === 3)).toBeUndefined();
    expect(lines.map((line) => line.moveNumber)).toEqual([1, 2]);
    expect(lines.every((line) => line.fix === null)).toBe(true);
  });

  it("n'enchaîne pas un mauvais coup à la suite d'un bon", () => {
    const games = [game("w", ITALIAN, { loss: { 4: 150 } }), game("w", ITALIAN, { loss: { 4: 130 } })];
    const [first] = buildRepertoire(games, "w");
    expect(first.pv).toEqual(["e2e4", "e7e5", "g1f3"]);
  });

  it("ne mélange pas les couleurs", () => {
    const games = [game("w", ITALIAN), game("w", SPANISH), game("b", ITALIAN), game("b", ITALIAN)];
    const black = buildRepertoire(games, "b");
    expect(black.length).toBeGreaterThan(0);
    expect(black.every((line) => line.color === "b" && new Chess(line.fen).turn() === "b")).toBe(true);
    expect(black[0].setupUci).toBe("e2e4");
  });

  it("nomme l'ouverture d'après la table", () => {
    const table = { "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -": "C20|King's Pawn Game" };
    const lines = buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w", table);
    expect(lines.every((line) => line.opening === "Partie du pion roi")).toBe(true);
    expect(groupByOpening(lines)).toHaveLength(1);
  });
});

describe("repertoireToMove", () => {
  it("donne un exercice dont la ligne attendue est la solution", () => {
    const [line] = buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w");
    const move = repertoireToMove(line)!;
    expect(move.pv).toEqual(line.pv);
    expect(move.bestUci).toBe("e2e4");
    expect(move.fenBefore).toBe(line.fen);
    expect(move.repertoire?.id).toBe(line.id);
    expect(move.color).toBe("w");
  });
});

describe("suivi et séances", () => {
  const lines = buildRepertoire([game("w", ITALIAN), game("w", SPANISH)], "w");

  it("une position réussie une fois reste à revoir, deux fois de suite elle est acquise", () => {
    let state = emptyRepertoireState();
    const id = lines[2].id;
    expect(repertoireStatus(state, id, NOW)).toBe("new");
    state = recordRepertoireResult(state, { id }, { ok: true, hints: 0, solutionShown: false, seconds: 3 }, NOW - 40 * DAY);
    expect(repertoireStatus(state, id, NOW)).toBe("due");
    state = recordRepertoireResult(state, { id }, { ok: true, hints: 0, solutionShown: false, seconds: 3 }, NOW - 1 * DAY);
    expect(repertoireStatus(state, id, NOW)).toBe("solid");
    expect(summarizeRepertoire(lines, state, NOW)).toMatchObject({ total: 3, solid: 1 });
  });

  it("a session places the missed positions among the new ones, which stay in the order of the game", () => {
    const state = emptyRepertoireState();
    state.entries[lines[2].id] = scheduleNext(null, { ok: false, hints: 0, solutionShown: false, seconds: 5 }, NOW - 3 * DAY);
    const picked = pickRepertoire(lines, state, { now: NOW, random: () => 0 });
    expect(picked[0].id).toBe(lines[0].id);
    expect(picked[1].id).toBe(lines[2].id);
  });

  it("ne propose pas une position que la ligne d'une autre a déjà fait rejouer", () => {
    const picked = pickRepertoire(lines, emptyRepertoireState(), { now: NOW });
    expect(picked.map((line) => line.id)).toEqual([lines[0].id]);
  });

  it("filtre par couleur", () => {
    const mixed = [...lines, ...buildRepertoire([game("b", ITALIAN), game("b", ITALIAN)], "b")];
    expect(pickRepertoire(mixed, emptyRepertoireState(), { color: "b", now: NOW }).every((line) => line.color === "b")).toBe(true);
  });

  it("relit un état enregistré et ignore ce qui n'a pas le bon format", () => {
    expect(parseRepertoireState(null)).toEqual(emptyRepertoireState());
    expect(parseRepertoireState({ version: 2 })).toEqual(emptyRepertoireState());
    const state = recordRepertoireResult(emptyRepertoireState(), { id: "w:x" }, { ok: true, hints: 0, solutionShown: false, seconds: 1 }, NOW);
    expect(parseRepertoireState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(parseRepertoireState({ version: 1, entries: [], log: [{ nope: 1 }] }).log).toEqual([]);
  });
});
