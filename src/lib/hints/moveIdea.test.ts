import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { givenMove, opponentThreat } from "./moveIdea";

/** The sentence for the last move of `line`. */
const say = (line: string) => {
  const sans = line.split(" ");
  const chess = new Chess();
  for (const san of sans.slice(0, -1)) chess.move(san);
  return givenMove(chess.fen(), sans[sans.length - 1]);
};

describe("givenMove", () => {
  it("says what the Evans Gambit moves do", () => {
    const evans = "e4 e5 Nf3 Nc6 Bc4 Bc5";
    expect(say(evans)).toBe("Joue Bc5 : développe le fou, qui vise f2.");
    expect(say(`${evans} b4`)).toBe("Joue b4 : offre un pion.");
    expect(say(`${evans} b4 Bxb4 c3`)).toBe("Joue c3 : menace son fou b4.");
    expect(say(`${evans} b4 Bxb4 c3 Ba5 d4 exd4 O-O dxc3 Qb3`)).toBe("Joue Qb3 : vise f7 avec le fou.");
  });

  it("reads quiet pawn moves", () => {
    expect(say("e4 e5 Nf3 Nc6 Bc4 Bc5 c3")).toBe("Joue c3 : prépare d4.");
    expect(say("d4 d5 c4")).toBe("Joue c4 : offre un pion et attaque le pion d5, au centre.");
    expect(say("e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4")).toBe("Joue h4 : prépare h5, contre son fou g6.");
    expect(say("e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6")).toBe("Joue h6 : laisse la case h7 au fou.");
    expect(say("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6")).toBe("Joue a6 : empêche le cavalier adverse de venir en b5.");
  });

  it("says that a trap move gives up the queen", () => {
    expect(say("e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5")).toBe("Joue Nxe5 pour capturer un pion, et offre ta dame.");
  });
});

/** What is said after the last move of `line`, played by the opponent. */
const threatened = (line: string) => {
  const sans = line.split(" ");
  const chess = new Chess();
  for (const san of sans.slice(0, -1)) chess.move(san);
  return opponentThreat(chess.fen(), sans[sans.length - 1]);
};

describe("opponentThreat", () => {
  it("says what the opponent's move attacks", () => {
    expect(threatened("e4 e5 Nf3")).toBe("L’adversaire joue Nf3 et menace ton pion e5.");
    expect(threatened("e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5")).toBe("L’adversaire joue Ng5 et menace ton pion f7, que seul ton roi défend.");
    expect(threatened("e4 e5 Qh5 Nc6 Bc4 g6 Qf3")).toBe("L’adversaire joue Qf3 et menace de mater en f7.");
    expect(threatened("d4 Nf6 c4 e6 Nc3 Bb4")).toBe("L’adversaire joue Bb4 : ton cavalier c3 est cloué contre ton roi.");
  });

  it("stays silent on a quiet move or a threat already there", () => {
    expect(threatened("e4 e5")).toBeNull();
    expect(threatened("e4 e5 Nf3 Nc6 Bb5 a6 Ba4")).toBeNull();
    expect(threatened("e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4")).toBeNull();
  });
});

describe("givenMove and pins", () => {
  it("does not announce a pawn pinned to its king", () => {
    const text = say("e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4");
    expect(text).toContain("Joue Bxb4");
    expect(text).not.toMatch(/cloué/);
  });
});
