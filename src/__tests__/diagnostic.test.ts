import { describe, it, expect } from "vitest";
import {
  MIN_GAMES_FOR_DIAGNOSIS,
  buildDiagnosis,
  collectPlayerSamples,
  computeTrend,
  countWeakness,
  gameMetrics,
  matchesWeakness,
  parsePgnTimestamp,
  weaknessIdsOf,
  resolvePlayerColor,
  resultForColor,
  type AnalysisInput,
  type PlayerGameSample,
  type WeaknessId,
  ACCURACY_CHART_GAMES,
  computeAccuracyTrend,
  playersByGames,
} from "../lib/diagnostic";
import { phasesForMoves } from "../lib/phases";
import type { MoveClass, ReviewMove, TacticalMotifType } from "../lib/types";
import { setDefaultPlayer } from "../lib/defaultPlayer";

// The followed nickname is no longer hard-coded: this file's fixtures play under « Joueur1 ».
beforeEach(() => setDefaultPlayer("Joueur1"));

const OPENING_FEN = (ply: number) => `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 ${ply}`;
const ENDGAME_FEN = (ply: number) => `8/5k2/8/8/8/8/4K3/8 w - - 0 ${ply}`;

type MoveOptions = {
  cls?: MoveClass;
  before?: number;
  after?: number;
  motifs?: TacticalMotifType[];
  endgame?: boolean;
  bestSan?: string;
};

/** Synthetic move: White plays on odd half-moves. */
function move(ply: number, options: MoveOptions = {}): ReviewMove {
  const cls = options.cls ?? "good";
  return {
    ply,
    moveNumber: Math.ceil(ply / 2),
    color: ply % 2 === 1 ? "w" : "b",
    san: `Cf${ply}`,
    uci: `g1f${(ply % 8) + 1}`,
    fenBefore: options.endgame ? ENDGAME_FEN(ply) : OPENING_FEN(ply),
    fenAfter: options.endgame ? ENDGAME_FEN(ply + 1) : OPENING_FEN(ply + 1),
    evalBefore: options.before ?? 0,
    evalAfterForMover: options.after ?? 0,
    cpLoss: 0,
    classification: cls,
    bestSan: options.bestSan,
    pv: [],
    tacticalMotifs: (options.motifs ?? []).map((type) => ({ type, label: type, description: type })),
  };
}

/** Returns the positions specific to a game (the FEN's half-move counter depends on the identifier). */
function withGameSeed(gameId: string, moves: ReviewMove[]): ReviewMove[] {
  const seed = [...gameId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const tag = (fen: string) => fen.replace(/ 0 (\d+)$/, ` ${seed} $1`);
  return moves.map((item) => ({ ...item, fenBefore: tag(item.fenBefore), fenAfter: tag(item.fenAfter) }));
}

function analysis(
  gameId: string,
  moves: ReviewMove[],
  options: { white?: string; black?: string; result?: string; date?: string; createdAt?: string } = {},
): AnalysisInput {
  moves = withGameSeed(gameId, moves);
  return {
    gameId,
    createdAt: options.createdAt ?? "2026-10-01T10:00:00.000Z",
    review: {
      game: {
        headers: {
          White: options.white ?? "Joueur1",
          Black: options.black ?? "Adversaire",
          Result: options.result ?? "0-1",
          ...(options.date ? { Date: options.date } : {}),
        },
        moves: [],
        positions: [],
      },
      moves,
      whiteAccuracy: 0,
      blackAccuracy: 0,
      evaluationsWhitePov: [],
    },
  };
}

/** Game of 14 White moves: 6 in the opening (plies 1..11), then 8 in the middlegame (plies 21..35). */
function standardMoves(overrides: Record<number, MoveOptions> = {}): ReviewMove[] {
  const plies = [1, 3, 5, 7, 9, 11, 21, 23, 25, 27, 29, 31, 33, 35];
  const all: ReviewMove[] = [];
  for (const ply of plies) {
    all.push(move(ply, overrides[ply]));
    all.push(move(ply + 1)); // neutral black reply
  }
  return all;
}

function samplesFrom(analyses: AnalysisInput[], playerName = ""): PlayerGameSample[] {
  return collectPlayerSamples(analyses, [], playerName);
}

const BLUNDER: MoveOptions = { cls: "blunder", before: 100, after: -500, motifs: ["hanging-piece"], bestSan: "Dd2" };

describe("players offered when the username is missing", () => {
  it("puts the name with the most games first, a game analysed twice counting once", () => {
    const versus = (id: string, white: string, black: string) => analysis(id, [], { white, black });
    const names = playersByGames(
      [versus("a", "Zed", "Bob"), versus("b", "Ann", "Zed"), versus("c", "Zed", "Cid"), versus("d", "Bob", "Dan"), versus("d", "Bob", "Dan")],
      [],
    );
    expect(names).toEqual(["Zed", "Bob", "Ann", "Cid", "Dan"]);
  });
});

describe("identification du joueur", () => {
  it("détecte Joueur1 par défaut, sans tenir compte de la casse", () => {
    expect(resolvePlayerColor("JOUEUR1", "x", "")).toBe("w");
    expect(resolvePlayerColor("x", "joueur1_77", "")).toBe("b");
  });

  it("utilise l'égalité exacte quand un nom est choisi", () => {
    expect(resolvePlayerColor("Alice", "Bob", "alice")).toBe("w");
    expect(resolvePlayerColor("Alice2", "Bob", "alice")).toBeNull();
  });

  it("ne devine pas la couleur quand le nom est absent", () => {
    expect(resolvePlayerColor("Alice", "Bob", "")).toBeNull();
  });
});

describe("en-têtes PGN", () => {
  it("lit la date et l'heure UTC", () => {
    expect(parsePgnTimestamp({ UTCDate: "2026.10.02", UTCTime: "08:30:00" })).toBe(Date.UTC(2026, 9, 2, 8, 30, 0));
    expect(parsePgnTimestamp({ Date: "2026.10.02" })).toBe(Date.UTC(2026, 9, 2));
  });

  it("ignore les dates inconnues", () => {
    expect(parsePgnTimestamp({ Date: "????.??.??" })).toBeNull();
    expect(parsePgnTimestamp({})).toBeNull();
  });

  it("convertit le résultat du point de vue du joueur", () => {
    expect(resultForColor("1-0", "w")).toBe("win");
    expect(resultForColor("1-0", "b")).toBe("loss");
    expect(resultForColor("0-1", "b")).toBe("win");
    expect(resultForColor("1/2-1/2", "w")).toBe("draw");
    expect(resultForColor("*", "w")).toBe("unknown");
    expect(resultForColor(undefined, "w")).toBe("unknown");
  });
});

describe("collectPlayerSamples", () => {
  it("ne garde que les coups du joueur suivi", () => {
    const [sample] = samplesFrom([analysis("g1", standardMoves())]);
    expect(sample.color).toBe("w");
    expect(sample.moves).toHaveLength(14);
    expect(sample.moves.every(({ move: item }) => item.color === "w")).toBe(true);
  });

  it("suit les Noirs quand le joueur les a", () => {
    const [sample] = samplesFrom([analysis("g1", standardMoves(), { white: "Autre", black: "Joueur1" })]);
    expect(sample.color).toBe("b");
    expect(sample.moves.every(({ move: item }) => item.color === "b")).toBe(true);
  });

  it("ignore les parties où le joueur n'est pas identifié", () => {
    expect(samplesFrom([analysis("g1", standardMoves(), { white: "A", black: "B" })])).toHaveLength(0);
  });

  it("ne garde que la dernière analyse de chaque partie", () => {
    const older = analysis("g1", standardMoves(), { createdAt: "2026-10-01T10:00:00.000Z" });
    const newer = analysis("g1", standardMoves({ 1: BLUNDER }), { createdAt: "2026-10-05T10:00:00.000Z" });
    const samples = samplesFrom([older, newer]);
    expect(samples).toHaveLength(1);
    expect(gameMetrics(samples[0]).blunders).toBe(1);
  });

  it("trie les parties de la plus ancienne à la plus récente (date PGN prioritaire)", () => {
    const late = analysis("late", standardMoves(), { date: "2026.10.20", createdAt: "2026-10-01T00:00:00.000Z" });
    const early = analysis("early", standardMoves(), { date: "2026.10.02", createdAt: "2026-10-25T00:00:00.000Z" });
    expect(samplesFrom([late, early]).map((sample) => sample.gameId)).toEqual(["early", "late"]);
  });

  it("attribue les phases d'après la position avant le coup", () => {
    const [sample] = samplesFrom([analysis("g1", standardMoves())]);
    expect(sample.moves.slice(0, 6).every((item) => item.phase === "opening")).toBe(true);
    expect(sample.moves[6].phase).toBe("middlegame");
    expect(phasesForMoves([move(30, { endgame: true })])).toEqual(["endgame"]);
  });
});

describe("matchesWeakness", () => {
  const playerMove = (options: MoveOptions, ply = 21) => ({ move: move(ply, options), phase: "middlegame" as const });

  it("compte une gaffe, ou une erreur avec pièce en prise, comme faute de sécurité", () => {
    expect(matchesWeakness("safety", playerMove({ cls: "blunder" }))).toBe(true);
    expect(matchesWeakness("safety", playerMove({ cls: "mistake", motifs: ["hanging-piece"] }))).toBe(true);
  });

  it("ne compte pas une pièce « en prise » quand le coup n'a rien coûté", () => {
    expect(matchesWeakness("safety", playerMove({ cls: "good", motifs: ["hanging-piece"] }))).toBe(false);
    expect(matchesWeakness("safety", playerMove({ cls: "best", motifs: ["hanging-piece"] }))).toBe(false);
  });

  it("ne traite jamais fourchette, clouage ou échec à la découverte comme une faiblesse", () => {
    const ids: WeaknessId[] = ["safety", "missed-mate", "calculation", "conversion", "opening", "endgame"];
    for (const motif of ["fork", "pin", "discovered-check"] as const) {
      for (const id of ids) {
        expect(matchesWeakness(id, playerMove({ cls: "good", motifs: [motif] }))).toBe(false);
      }
    }
  });

  it("garde le mat manqué dans sa propre catégorie", () => {
    const missed = playerMove({ cls: "blunder", motifs: ["missed-mate"] });
    expect(matchesWeakness("missed-mate", missed)).toBe(true);
    expect(matchesWeakness("safety", missed)).toBe(false);
    expect(matchesWeakness("calculation", missed)).toBe(false);
  });

  it("classe une erreur franche sans pièce en prise dans le calcul", () => {
    expect(matchesWeakness("calculation", playerMove({ cls: "mistake" }))).toBe(true);
    expect(matchesWeakness("calculation", playerMove({ cls: "mistake", motifs: ["hanging-piece"] }))).toBe(false);
    expect(matchesWeakness("calculation", playerMove({ cls: "inaccuracy" }))).toBe(false);
  });

  it("détecte un avantage gâché seulement depuis une position nettement meilleure", () => {
    expect(matchesWeakness("conversion", playerMove({ before: 400, after: 0 }))).toBe(true);
    expect(matchesWeakness("conversion", playerMove({ before: 100, after: -300 }))).toBe(false);
    expect(matchesWeakness("conversion", playerMove({ before: 400, after: 350 }))).toBe(false);
  });

  it("traite les mats comme des résultats, pas comme des centipions", () => {
    // Mate for the player before the move (expected score 1), then nothing after: advantage wasted.
    const throwAway = { move: { ...move(21, { before: 0, after: 0 }), evalBeforeMate: 2, evalAfterMate: null }, phase: "middlegame" as const };
    expect(matchesWeakness("conversion", throwAway)).toBe(true);
  });

  it("limite les erreurs de phase à la phase concernée", () => {
    expect(matchesWeakness("opening", { move: move(3, { cls: "inaccuracy" }), phase: "opening" })).toBe(true);
    expect(matchesWeakness("opening", { move: move(3, { cls: "inaccuracy" }), phase: "middlegame" })).toBe(false);
    expect(matchesWeakness("endgame", { move: move(41, { cls: "mistake", endgame: true }), phase: "endgame" })).toBe(true);
    expect(matchesWeakness("endgame", { move: move(41, { cls: "good", endgame: true }), phase: "endgame" })).toBe(false);
  });
});

describe("buildDiagnosis", () => {
  it("signale l'absence de données", () => {
    const diagnosis = buildDiagnosis([], "");
    expect(diagnosis.status).toBe("no-data");
    expect(diagnosis.weaknesses).toHaveLength(0);
    expect(diagnosis.accuracy).toBeNull();
    expect(diagnosis.protocol.length).toBeGreaterThan(0);
    expect(diagnosis.playerName).toBe("Joueur1");
  });

  it("refuse de conclure en dessous du seuil de parties et propose un protocole", () => {
    const analyses = [1, 2, 3].map((n) => analysis(`g${n}`, standardMoves({ 21: BLUNDER })));
    const diagnosis = buildDiagnosis(samplesFrom(analyses), "");
    expect(diagnosis.analyzedGames).toBe(3);
    expect(diagnosis.status).toBe("insufficient");
    expect(diagnosis.protocol.length).toBeGreaterThan(0);
    expect(diagnosis.protocol[0]).toContain("3");
  });

  it("identifie une faiblesse récurrente de sécurité tactique avec des exemples", () => {
    const analyses = Array.from({ length: 6 }, (_, n) =>
      analysis(`g${n}`, standardMoves(n < 4 ? { 21: BLUNDER } : {}), { createdAt: `2026-10-0${n + 1}T10:00:00.000Z` }),
    );
    const diagnosis = buildDiagnosis(samplesFrom(analyses), "");
    expect(diagnosis.status).toBe("ok");
    expect(diagnosis.analyzedGames).toBe(6);
    const [first] = diagnosis.weaknesses;
    expect(first.id).toBe("safety");
    expect(first.status).toBe("recurrent");
    expect(first.occurrences).toBe(4);
    expect(first.games).toBe(4);
    expect(first.perGame).toBeCloseTo(0.7, 1);
    expect(first.examples.length).toBeGreaterThan(0);
    expect(first.examples.length).toBeLessThanOrEqual(3);
    expect(first.examples[0].note).toContain("Dd2");
    expect(first.summary).toContain("4 coups dans 4 parties sur 6 analysées");
    expect(diagnosis.gamesWithoutBlunder).toBe(2);
  });

  it("marque « à surveiller » une faiblesse qui n'est pas répétée", () => {
    const analyses = Array.from({ length: 5 }, (_, n) => analysis(`g${n}`, standardMoves(n === 0 ? { 21: BLUNDER } : {})));
    const [first] = buildDiagnosis(samplesFrom(analyses), "").weaknesses;
    expect(first.id).toBe("safety");
    expect(first.status).toBe("watch");
  });

  it("ne répète pas une faiblesse déjà couverte par une priorité retenue", () => {
    // Each blunder starts from a winning position: « avantage gâché » covers « sécurité » and must not be doubled.
    const winningBlunder: MoveOptions = { ...BLUNDER, before: 500, after: -400 };
    const analyses = Array.from({ length: 5 }, (_, n) => analysis(`g${n}`, standardMoves({ 21: winningBlunder })));
    const ids = buildDiagnosis(samplesFrom(analyses), "").weaknesses.map((item) => item.id);
    expect(ids).toContain("safety");
    expect(ids).not.toContain("conversion");
  });

  it("classe les mats manqués à part et avant les faiblesses de niveau inférieur", () => {
    const analyses = Array.from({ length: 5 }, (_, n) =>
      analysis(`g${n}`, standardMoves({
        21: { cls: "blunder", before: 10000, after: 0, motifs: ["missed-mate"] },
        23: { cls: "mistake", before: 0, after: -300 },
      })),
    );
    const ids = buildDiagnosis(samplesFrom(analyses), "").weaknesses.map((item) => item.id);
    expect(ids[0]).toBe("missed-mate");
    expect(ids).toContain("calculation");
    expect(ids.indexOf("missed-mate")).toBeLessThan(ids.indexOf("calculation"));
  });

  it("n'invente pas de faiblesse sur des parties sans erreur", () => {
    const analyses = Array.from({ length: 6 }, (_, n) => analysis(`g${n}`, standardMoves()));
    const diagnosis = buildDiagnosis(samplesFrom(analyses), "");
    expect(diagnosis.status).toBe("ok");
    expect(diagnosis.weaknesses).toHaveLength(0);
    expect(diagnosis.blundersPerGame).toBe(0);
  });

  it("retient l'ouverture comme faiblesse seulement avec un écart net et assez de coups", () => {
    // 5 games x 6 opening moves = 30 moves; two heavy mistakes per game, all in the opening.
    const weakOpening: MoveOptions = { cls: "inaccuracy", before: 0, after: -600 };
    const analyses = Array.from({ length: 5 }, (_, n) => analysis(`g${n}`, standardMoves({ 1: weakOpening, 3: weakOpening })));
    const diagnosis = buildDiagnosis(samplesFrom(analyses), "");
    const opening = diagnosis.phases.find((item) => item.phase === "opening");
    expect(opening?.moves).toBe(30);
    expect(diagnosis.weaknesses.map((item) => item.id)).toContain("opening");

    const flat = Array.from({ length: 5 }, (_, n) => analysis(`h${n}`, standardMoves()));
    expect(buildDiagnosis(samplesFrom(flat), "").weaknesses.map((item) => item.id)).not.toContain("opening");
  });

  it("compte les positions gagnantes non converties selon le résultat", () => {
    const ahead: MoveOptions = { before: 600, after: 600 };
    const analyses = [
      analysis("a", standardMoves({ 21: ahead }), { result: "1-0" }),
      analysis("b", standardMoves({ 21: ahead }), { result: "0-1" }),
      analysis("c", standardMoves({ 21: ahead }), { result: "1/2-1/2" }),
      analysis("d", standardMoves({ 21: ahead }), { result: "*" }),
      analysis("e", standardMoves()),
    ];
    const { conversion } = buildDiagnosis(samplesFrom(analyses), "");
    expect(conversion).toEqual({ reached: 3, converted: 1, unknownResult: 1 });
  });

  it("ne montre pas deux fois le même coup en exemple, même quand deux priorités se recoupent en partie", () => {
    // Ply 21: blunder from a winning position (safety AND wasted advantage). Ply 23: wasted advantage alone.
    const winningBlunder: MoveOptions = { ...BLUNDER, before: 500, after: -400 };
    const squandered: MoveOptions = { cls: "inaccuracy", before: 500, after: 0 };
    const analyses = Array.from({ length: 5 }, (_, n) => analysis(`g${n}`, standardMoves({ 21: winningBlunder, 23: squandered })));
    const weaknesses = buildDiagnosis(samplesFrom(analyses), "").weaknesses;
    expect(weaknesses.map((item) => item.id)).toEqual(["safety", "conversion"]);
    const keys = weaknesses.flatMap((item) => item.examples).map((example) => `${example.move.fenBefore}:${example.move.uci}`);
    expect(keys.length).toBeGreaterThan(0);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("computeTrend", () => {
  const gameWithBlunders = (id: string, day: number, blunders: number) => {
    const overrides: Record<number, MoveOptions> = {};
    if (blunders >= 1) overrides[21] = BLUNDER;
    if (blunders >= 2) overrides[23] = BLUNDER;
    return analysis(id, standardMoves(overrides), { date: `2026.10.${String(day).padStart(2, "0")}` });
  };

  it("refuse de comparer avec moins de 6 parties", () => {
    const analyses = Array.from({ length: 5 }, (_, n) => gameWithBlunders(`g${n}`, n + 1, 0));
    expect(computeTrend(samplesFrom(analyses))).toBeNull();
  });

  it("détecte une amélioration entre deux fenêtres de même taille", () => {
    const analyses = [
      ...Array.from({ length: 4 }, (_, n) => gameWithBlunders(`old${n}`, n + 1, 2)),
      ...Array.from({ length: 4 }, (_, n) => gameWithBlunders(`new${n}`, n + 10, 0)),
    ];
    const trend = computeTrend(samplesFrom(analyses));
    expect(trend?.windowSize).toBe(4);
    expect(trend?.previous.blundersPerGame).toBe(2);
    expect(trend?.recent.blundersPerGame).toBe(0);
    expect(trend?.direction).toBe("better");
  });

  it("détecte une dégradation et une stabilité", () => {
    const worse = [
      ...Array.from({ length: 3 }, (_, n) => gameWithBlunders(`old${n}`, n + 1, 0)),
      ...Array.from({ length: 3 }, (_, n) => gameWithBlunders(`new${n}`, n + 10, 1)),
    ];
    expect(computeTrend(samplesFrom(worse))?.direction).toBe("worse");

    const stable = Array.from({ length: 6 }, (_, n) => gameWithBlunders(`s${n}`, n + 1, 1));
    expect(computeTrend(samplesFrom(stable))?.direction).toBe("stable");
  });
});

describe("weaknessIdsOf", () => {
  it("liste toutes les catégories d'un coup dans l'ordre de priorité", () => {
    const both = { move: move(21, { cls: "blunder", before: 500, after: -400, motifs: ["hanging-piece"] }), phase: "middlegame" as const };
    expect(weaknessIdsOf(both)).toEqual(["safety", "conversion"]);
    const opening = { move: move(3, { cls: "inaccuracy" }), phase: "opening" as const };
    expect(weaknessIdsOf(opening)).toEqual(["opening"]);
    expect(weaknessIdsOf({ move: move(21), phase: "middlegame" as const })).toEqual([]);
  });
});

describe("constantes", () => {
  it("garde un seuil de diagnostic cohérent avec le protocole", () => {
    expect(MIN_GAMES_FOR_DIAGNOSIS).toBeGreaterThanOrEqual(5);
  });
});

describe("points forts tactiques", () => {
  it("compte les motifs créés par de très bons coups, sans les coups qui laissent une pièce en prise ni les menaces", () => {
    const moves = [
      move(1, { cls: "best", motifs: ["fork"] }),
      move(3, { cls: "excellent", motifs: ["fork", "pin"] }),
      move(5, { cls: "best", motifs: ["fork", "hanging-piece"] }),
      move(7, { cls: "good", motifs: ["skewer"] }),
      move(9, { cls: "best", motifs: ["back-rank-threat"] }),
    ];
    const diagnosis = buildDiagnosis(samplesFrom([analysis("g1", moves)]), "");
    expect(diagnosis.strengths).toEqual([
      { type: "fork", label: "Fourchettes", count: 2, games: 1 },
      { type: "pin", label: "Clouages", count: 1, games: 1 },
    ]);
  });

  it("reste vide sans motif", () => {
    expect(buildDiagnosis(samplesFrom([analysis("g1", [move(1, { cls: "best" })])]), "").strengths).toEqual([]);
  });
});

describe("computeAccuracyTrend", () => {
  const LOSS: MoveOptions = { cls: "blunder", before: 0, after: -400 };
  const clean = () => standardMoves();
  const messy = () => standardMoves({ 1: LOSS, 3: LOSS, 5: LOSS, 7: LOSS });
  const games = (list: ReviewMove[][]) => samplesFrom(list.map((moves, index) => analysis(`g${index}`, moves, { createdAt: `2026-10-${String(index + 1).padStart(2, "0")}T10:00:00.000Z` })), "Joueur1");

  it("attend 6 parties", () => {
    expect(computeAccuracyTrend(games([clean(), clean(), clean(), clean(), clean()]))).toBeNull();
  });

  it("voit un progrès net", () => {
    const trend = computeAccuracyTrend(games([messy(), messy(), messy(), clean(), clean(), clean()]))!;
    expect(trend.direction).toBe("better");
    expect(trend.windowSize).toBe(3);
    expect(trend.recent).toBeGreaterThan(trend.previous);
    expect(trend.points).toHaveLength(6);
    expect(trend.points[0].worst?.classification).toBe("blunder");
    expect(trend.points[5].worst).toBeNull();
  });

  it("ne prend pas des variations d'une partie à l'autre pour un progrès", () => {
    const trend = computeAccuracyTrend(games([messy(), clean(), messy(), clean(), messy(), clean()]))!;
    expect(trend.recent).toBeGreaterThan(trend.previous);
    expect(trend.direction).toBe("stable");
  });

  it("lisse la courbe sur les parties d'avant, sans dépasser 30 points", () => {
    const list = Array.from({ length: 28 }, (_, index) => (index % 2 ? clean() : messy()));
    const samples = games([...list, ...list.slice(0, 6)]);
    const { points } = computeAccuracyTrend(samples)!;
    expect(points).toHaveLength(ACCURACY_CHART_GAMES);
    expect(points[0].average).not.toBe(points[0].accuracy);
  });
});
