import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { DRILL_MAX_PLIES, acceptedMoves, drawRound, drillItems, opponentMove, retarget, roundOver, startRound, type DrillItem } from "../lib/drill";
import { buildFamilies } from "../lib/openingBook";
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
