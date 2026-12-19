import { describe, expect, it } from "vitest";
import { showsSignal } from "../lib/habitFocus";
import { signalQuestion } from "../lib/tacticSignals";
import type { ReviewMove } from "../lib/types";

const position = (fenBefore: string, bestUci: string, pv: string[] = [bestUci]) => ({ fenBefore, bestUci, pv, uci: "", san: "", evalBefore: 20 }) as unknown as ReviewMove;
const ask = (move: ReviewMove) => signalQuestion(move, () => 0.5);
const right = (move: ReviewMove) => ask(move)!.choices.filter((choice) => choice.correct).map((choice) => choice.text);

describe("signalQuestion", () => {
  it("names the piece en prise and shows it", () => {
    const hanging = position("2b1k2r/8/p7/3n4/8/8/6PP/3R2K1 w - - 0 1", "d1d5");
    expect(right(hanging)).toEqual(["Pièce en prise"]);
    expect(ask(hanging)!.squares).toEqual(["d5"]);
    expect(ask(hanging)!.confirmed).toBe("Oui : son cavalier d5 est en prise. À toi de calculer.");
  });

  it("counts a defended piece that a pawn can take", () => {
    const knight = position("rnbqkb1r/ppp1pppp/3p4/4n3/3PP3/2N4P/PPP2PP1/R1BQKBNR w KQkq - 0 5", "d4e5", ["d4e5", "d6e5", "d1d8", "e8d8"]);
    expect(right(knight)).toEqual(["Pièce en prise"]);
    expect(ask(knight)!.squares).toEqual(["e5"]);
  });

  it("does not call a piece hanging when an exchange of equals only nets a pawn", () => {
    // Bxc3+ bxc3 Qxc3+: the knight is traded, the gain is the c3 pawn.
    const trade = position("r1b2k1r/pp1p1ppp/2nN1B2/q3p3/1b2P3/2N5/PPP2PPP/R2QKB1R b KQ - 0 9", "b4c3", ["b4c3", "b2c3", "a5c3", "d1d2", "c3a1"]);
    expect(ask(trade)?.choices.find((choice) => choice.correct)?.text).not.toBe("Pièce en prise");
  });

  it("names a fork and shows its two targets", () => {
    const fork = position("4k3/1n6/8/8/8/8/2Q5/6K1 w - - 0 1", "c2e4", ["c2e4", "e8d7", "e4b7"]);
    expect(right(fork)).toEqual(["Fourchette"]);
    expect([...ask(fork)!.squares].sort()).toEqual(["b7", "e8"]);
  });

  it("marks only their weaknesses, never the piece that unmasks a discovered attack", () => {
    const discovered = position("4k3/3q4/8/4N3/8/8/8/4R1K1 w - - 0 1", "e5d7", ["e5d7", "e8d7"]);
    const question = ask(discovered)!;
    expect(question.squares.length).toBeGreaterThan(0);
    expect(question.squares).not.toContain("e1");
    expect(question.squares).not.toContain("e5");
  });

  it("tells the sessions which positions show a given signal", () => {
    const fork = position("4k3/1n6/8/8/8/8/2Q5/6K1 w - - 0 1", "c2e4", ["c2e4", "e8d7", "e4b7"]);
    expect(showsSignal(fork, new Set(["fork"]))).toBe(true);
    expect(showsSignal(fork, new Set(["pin"]))).toBe(false);
  });

  it("offers four answers at most, “Aucun signal” last", () => {
    const { choices } = ask(position("2b1k2r/8/p7/3n4/8/8/6PP/3R2K1 w - - 0 1", "d1d5"))!;
    expect(choices).toHaveLength(4);
    expect(choices[3]).toMatchObject({ text: "Aucun signal", correct: false });
    expect(new Set(choices.map((choice) => choice.text)).size).toBe(4);
  });

  const MIDDLEGAME = "rnbqkb1r/ppp1pppp/5n2/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq - 2";
  const CALM = ["c1f4", "e7e6", "e2e3", "f8d6"];

  it("answers “no signal” in some calm middlegames, and skips the others", () => {
    // The same development move, the position differing only by the move number (which seeds the choice).
    const quiet = Array.from({ length: 12 }, (_, index) => position(`${MIDDLEGAME} ${index + 1}`, "c1f4", CALM));
    const asked = quiet.map(ask).filter((question) => question !== null);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.length).toBeLessThan(quiet.length);
    for (const question of asked) {
      expect(question.theme).toBeNull();
      expect(question.choices.filter((choice) => choice.correct).map((choice) => choice.text)).toEqual(["Aucun signal"]);
      expect(question.squares).toEqual([]);
    }
  });

  it("never calls quiet an endgame, an unbalanced position or a line that is too short", () => {
    const asked = (move: ReviewMove) => Array.from({ length: 12 }, (_, index) => ask({ ...move, fenBefore: move.fenBefore.replace(/d+$/, String(index + 1)) })).some(Boolean);
    expect(asked(position("4k3/2pppp2/8/8/8/8/6PP/4K1N1 w - - 0 1", "g1f3", ["g1f3", "e8e7", "f3d4", "e7d6"]))).toBe(false);
    expect(asked({ ...position(`${MIDDLEGAME} 1`, "c1f4", CALM), evalBefore: 300 })).toBe(false);
    expect(asked(position(`${MIDDLEGAME} 1`, "c1f4", CALM.slice(0, 2)))).toBe(false);
  });

  it("claims nothing it cannot show: a motif that only comes later in the line stays unasked", () => {
    // A calm first move, the line winning material further on.
    expect(ask(position("4k3/1n6/8/8/8/8/2Q5/6K1 w - - 0 1", "g1f2", ["g1f2", "e8d8", "c2c6", "d8c8", "c6b7"]))).toBeNull();
  });

  it("stays silent when the player is threatened or in check", () => {
    expect(ask(position("4k3/8/8/3r4/8/8/8/3NK3 w - - 0 1", "e1e2"))).toBeNull();
    expect(ask(position("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1", "e1e2"))).toBeNull();
  });
});
