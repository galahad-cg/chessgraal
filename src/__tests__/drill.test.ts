import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { DRILL_MAX_PLIES, acceptedMoves, drawRound, drillItems, drillSummary, facedWithBlack, favoritesToReview, linkedTraps, opponentMove, retarget, roundOver, startRound, trapDrillItems, type DrillItem } from "../lib/drill";
import { favoriteId } from "../lib/favorites";
import { buildFamilies, nodeAt, withCollections, type OpeningStudy } from "../lib/openingBook";
import { TRAPS } from "../lib/traps";

const line = (name: string, moves: string) => ({ eco: "C50", name, moves: moves.split(" ") });
const families = buildFamilies([
  line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5"),
  line("Italian Game: Two Knights Defense", "e4 e5 Nf3 Nc6 Bc4 Nf6"),
  line("Scotch Game", "e4 e5 Nf3 Nc6 d4"),
]);
const items = (openings: string[], traps: string[], progress = {}) => drillItems(
  { openings: openings.map((family) => ({ color: "w" as const, family, variation: null })), traps }, families, {}, progress, 0);
const byId = (list: DrillItem[], part: string) => list.find((item) => item.id.includes(part))!;
const trap = TRAPS.find((candidate) => candidate.parades?.length && candidate.side === "w")!;

describe("drill", () => {
  it("counts the favourites worth a review: new or due openings (either side), traps not yet played flawlessly", () => {
    const favorites = { openings: [{ color: "w" as const, family: "Italian Game", variation: null }, { color: "w" as const, family: "Scotch Game", variation: null }], traps: ["blackburne", "legal"] };
    expect(favoritesToReview(favorites, {}, {}, 0)).toBe(4);
    const solid = { streak: 3, attempts: 3, intervalDays: 8, dueAt: new Date(10 * 86400000).toISOString() } as OpeningStudy[string];
    const study: OpeningStudy = { "w|Italian Game|*": solid, "b|Italian Game|*": solid };
    const progress = { blackburne: { clean: 1, played: 1, last: "", lastClean: true } };
    expect(favoritesToReview(favorites, study, progress, 0)).toBe(2);
    expect(favoritesToReview({ openings: [], traps: [] }, {}, {}, 0)).toBe(0);
  });
  it("trains an opening kept as White with both colours, and only the traps that were hearted", () => {
    const book = buildFamilies([line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5")]);
    const hearted = { openings: [{ color: "w" as const, family: "Italian Game", variation: null }], traps: ["blackburne"] };
    const list = drillItems(hearted, book, {}, {}, 0);
    expect(list.map((item) => `${item.id}:${item.color}`).sort()).toEqual(["b|Italian Game|*:b", "blackburne:b", "w|Italian Game|*:w"].sort());
    expect(drillSummary(list)).toEqual({ white: 1, black: 2 });
  });

  it("plays White only with the openings and traps that start like a White favourite", () => {
    const book = buildFamilies([line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5"), line("Queen's Gambit Declined", "d4 d5 c4 e6")]);
    const black = { color: "b" as const, family: "Queen's Gambit Declined", variation: null };
    const traps = ["legal", "hollandaise"];
    const ids = (openings: { color: "w" | "b"; family: string; variation: null }[]) => drillItems({ openings, traps }, book, {}, {}, 0).map((item) => item.id).sort();
    expect(ids([{ color: "w", family: "Italian Game", variation: null }, black]))
      .toEqual(["b|Italian Game|*", "b|Queen's Gambit Declined|*", "legal", "w|Italian Game|*"].sort());
    expect(ids([black])).toEqual(["b|Queen's Gambit Declined|*", "hollandaise", "legal"].sort());
    // What the series never trains is not asked for.
    const solid = { streak: 3, attempts: 3, intervalDays: 8, dueAt: new Date(10 * 86400000).toISOString() } as OpeningStudy[string];
    expect(favoritesToReview({ openings: [black], traps: [] }, { "b|Queen's Gambit Declined|*": solid }, {}, 0)).toBe(0);
  });

  it("lists the traps set from an opening, for either side", () => {
    const fegatello = TRAPS.find((candidate) => candidate.id === "fegatello")!;
    const blackburne = TRAPS.find((candidate) => candidate.id === "blackburne")!;
    const book = buildFamilies([
      line("Italian Game", fegatello.moves.slice(0, fegatello.mistakePly).join(" ")),
      line("Italian Game", blackburne.moves.slice(0, blackburne.mistakePly).join(" ")),
      line("Sicilian Defense", "e4 c5 Nf3 d6"),
    ]);
    expect(linkedTraps(book.find((family) => family.id === "Italian Game")!.lines).map((linked) => `${linked.id}:${linked.side}`).sort()).toEqual(["blackburne:b", "fegatello:w"]);
    expect(linkedTraps(book.find((family) => family.id === "Sicilian Defense")!.lines)).toEqual([]);
  });

  it("makes a mixed series of all the traps, either side, the hearted ones weighing more", () => {
    const items = trapDrillItems({ openings: [], traps: ["legal"] }, {});
    expect(items).toHaveLength(TRAPS.length);
    expect(new Set(items.map((item) => item.color))).toEqual(new Set(["w", "b"]));
    const weight = (id: string) => items.find((item) => item.id === id)!.weight;
    expect(weight("legal")).toBeGreaterThan(weight("fegatello"));
  });

  it("draws the colour first, so that a single trap does not make one colour rare", () => {
    const white = TRAPS.filter((candidate) => candidate.side === "w").slice(0, 3);
    const black = TRAPS.find((candidate) => candidate.side === "b")!;
    const list = items([], [...white.map((candidate) => candidate.id), black.id]);
    let blackRounds = 0;
    for (let draw = 0; draw < 100; draw += 1) if (drawRound(list, null, () => (draw + 0.5) / 100).item.color === "b") blackRounds += 1;
    expect(blackRounds).toBeGreaterThanOrEqual(45);
    expect(blackRounds).toBeLessThanOrEqual(55);
  });

  it("accepts the moves of every favourite reaching the position, and follows the one chosen", () => {
    const list = items(["Italian Game", "Scotch Game"], []);
    const round = startRound(byId(list, "Italian"));
    const sans = ["e4", "e5", "Nf3", "Nc6"];
    expect(acceptedMoves(list, round, sans)).toEqual(["Bc4", "d4"]);
    expect(retarget(list, round, [...sans, "d4"]).item.id).toContain("Scotch");
    expect(retarget(list, round, [...sans, "Bc4"])).toBe(round);
  });

  it("only takes the trap's move once the trap is sprung", () => {
    const list = items([], [trap.id]);
    const round = startRound(list[0], () => 0.99);
    expect(round.parade).toBeNull();
    for (let ply = trap.mistakePly + 1; ply < round.line!.length; ply += 2) {
      expect(acceptedMoves(list, round, round.line!.slice(0, ply))).toEqual([round.line![ply]]);
    }
    expect(roundOver(round, round.line!)).toBe(true);
  });

  it("sometimes lets the opponent parry the trap", () => {
    const round = startRound(items([], [trap.id])[0], () => 0);
    expect(round.parade).not.toBeNull();
    expect(round.line![trap.mistakePly]).toBe(round.parade!.reply);
  });

  it("weighs a known trap less and never draws the same item twice in a row", () => {
    const other = TRAPS.find((candidate) => candidate.id !== trap.id)!;
    const list = items([], [trap.id, other.id], { [trap.id]: { clean: 1, played: 1, last: "", lastClean: true } });
    expect(byId(list, trap.id).weight).toBeLessThan(byId(list, other.id).weight);
    for (let draw = 0; draw < 20; draw += 1) expect(drawRound(list, other.id).item.id).toBe(trap.id);
  });

  it("plays a whole series of legal moves to its end", () => {
    const list = items(["Italian Game"], TRAPS.map((candidate) => candidate.id));
    for (const item of list) {
      let round = startRound(item);
      const sans: string[] = [];
      const chess = new Chess();
      while (!roundOver(round, sans)) {
        const mine = chess.turn() === round.item.color;
        const san = mine ? acceptedMoves(list, round, sans)[0] : opponentMove(round, sans)!;
        chess.move(san);
        sans.push(san);
        if (mine) round = retarget(list, round, sans);
        expect(sans.length).toBeLessThanOrEqual(Math.max(DRILL_MAX_PLIES, round.line?.length ?? 0));
      }
    }
  });
});

describe("Replies to 1.e4", () => {
  const book = withCollections(buildFamilies([
    ...Array.from({ length: 6 }, (_, index) => line("Sicilian Defense", `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a${index}`)),
    line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5"),
    line("French Defense", "e4 e6 d4 d5"),
    line("Queen's Gambit Declined", "d4 d5 c4 e6"),
  ]));
  const collection = book.find((family) => family.collection)!;
  const drill = drillItems({ openings: [{ color: "w", family: collection.id, variation: null }], traps: [] }, book, {}, {}, 0);

  it("is made of the defences to 1.e4 found in the book, first in the list, and plays White only", () => {
    expect(book[0]).toBe(collection);
    expect(collection.variations.map((variation) => variation.id)).toEqual(["Italian Game", "Sicilian Defense", "French Defense"]);
    expect(drill.map((item) => item.color)).toEqual(["w"]);
  });
  it("draws the first reply evenly, whatever the number of lines behind each defence, and never the previous one again", () => {
    const round = startRound(drill[0]);
    const seen = new Set<string>();
    for (let step = 0; step < 30; step += 1) seen.add(opponentMove(round, ["e4"], () => step / 30)!);
    expect([...seen].sort()).toEqual(["c5", "e5", "e6"]);
    for (let step = 0; step < 30; step += 1) expect(opponentMove(round, ["e4"], () => step / 30, "c5")).not.toBe("c5");
  });
  it("does not even the replies out further in the line", () => {
    expect(nodeAt(drill[0].tree, ["e4"])?.uniform).toBe(true);
    expect(nodeAt(drill[0].tree, ["e4", "c5"])?.uniform).toBeUndefined();
  });
});

describe("Replies to 1.d4", () => {
  const book = withCollections(buildFamilies([
    line("Queen's Gambit Declined", "d4 d5 c4 e6"),
    line("Queen's Gambit Declined", "d4 Nf6 c4 e6"),
    line("King's Indian Defense", "d4 Nf6 c4 g6"),
    line("Dutch Defense", "d4 f5 g3 Nf6"),
    line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5"),
    line("French Defense", "e4 e6 d4 d5"),
  ]));
  const collection = book.find((family) => family.collection === "d4")!;

  it("keeps, for each defence, the lines that start with its own first reply, and leaves the 1.e4 collection alone", () => {
    expect(collection.variations.map((variation) => [variation.id, variation.lines.length])).toEqual([["Queen's Gambit Declined", 1], ["King's Indian Defense", 1], ["Dutch Defense", 1]]);
    expect(collection.variations[0].lines[0].moves[1]).toBe("d5");
    expect(book.filter((family) => family.collection).map((family) => family.collection)).toEqual(["e4", "d4"]);
  });
  it("draws the first reply evenly among the defences", () => {
    const drill = drillItems({ openings: [{ color: "w" as const, family: collection.id, variation: null }], traps: [] }, book, {}, {}, 0);
    expect(drill.map((item) => item.color)).toEqual(["w"]);
    const seen = new Set<string>();
    for (let step = 0; step < 30; step += 1) seen.add(opponentMove(startRound(drill[0]), ["d4"], () => step / 30)!);
    expect([...seen].sort()).toEqual(["Nf6", "d5", "f5"]);
  });
});

describe("facedWithBlack", () => {
  const white = { color: "w" as const, family: "Italian Game", variation: null };
  const black = { color: "b" as const, family: "Italian Game", variation: null };
  const item = (color: "w" | "b") => ({ kind: "opening" as const, id: favoriteId({ ...white, color }), color, favorite: { ...white, color }, tree: { children: [] } as never, weight: 1 });

  it("names the openings kept as White only", () => {
    const items = [item("w"), item("b")];
    expect(facedWithBlack(items, { openings: [white], traps: [] })).toEqual(["Italian Game"]);
    expect(facedWithBlack(items, { openings: [white, black], traps: [] })).toEqual([]);
  });
});
