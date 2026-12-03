import { describe, it, expect } from "vitest";
import { clockAfterPlies, extractClocks, formatClock, inspectClocks, parseClockTag, parseTimeControlBase } from "../lib/clocks";

const MOVES = [
  { san: "e4", color: "w" as const },
  { san: "e5", color: "b" as const },
  { san: "Nf3", color: "w" as const },
  { san: "Nc6", color: "b" as const },
];

const CHESS_COM = `[Event "Live Chess"]
[White "Joueur1"]
[Black "Adversaire"]
[TimeControl "600+5"]
[Result "1-0"]

1. e4 {[%clk 0:09:58.7]} 1... e5 {[%clk 0:09:57.1]} 2. Nf3 {[%clk 0:09:50.2]} 2... Nc6 {[%clk 0:09:30]} 1-0`;

describe("parseClockTag", () => {
  it("lit heures, minutes et secondes avec dixièmes", () => {
    expect(parseClockTag("[%clk 0:09:58.7]")).toBeCloseTo(598.7, 5);
    expect(parseClockTag("{ [%clk 1:02:03] }")).toBe(3723);
    expect(parseClockTag("[%clk 0:00:09.3]")).toBeCloseTo(9.3, 5);
  });

  it("accepte aussi le format minutes:secondes", () => {
    expect(parseClockTag("[%clk 9:58.7]")).toBeCloseTo(598.7, 5);
    expect(parseClockTag("[%clk 10:00]")).toBe(600);
  });

  it("ignore les commentaires sans pendule", () => {
    expect(parseClockTag("bon coup")).toBeNull();
    expect(parseClockTag("[%emt 0:00:01]")).toBeNull();
  });
});

describe("parseTimeControlBase", () => {
  it("lit la base de temps", () => {
    expect(parseTimeControlBase("600+5")).toBe(600);
    expect(parseTimeControlBase("180")).toBe(180);
    expect(parseTimeControlBase(" 300+2 ")).toBe(300);
  });

  it("ignore les cadences non exploitables", () => {
    expect(parseTimeControlBase("1/86400")).toBeNull();
    expect(parseTimeControlBase("40/7200:900")).toBeNull();
    expect(parseTimeControlBase("-")).toBeNull();
    expect(parseTimeControlBase(undefined)).toBeNull();
  });
});

describe("extractClocks", () => {
  it("associe chaque pendule au bon demi-coup", () => {
    const clocks = extractClocks(CHESS_COM, MOVES, { TimeControl: "600+5" });
    expect(clocks?.initial).toBe(600);
    expect(clocks?.moves.map((move) => move.color)).toEqual(["w", "b", "w", "b"]);
    expect(clocks?.moves[0].seconds).toBeCloseTo(598.7, 5);
    expect(clocks?.moves[3].seconds).toBe(570);
  });

  it("renvoie null sans pendule dans le PGN", () => {
    expect(extractClocks("[Event \"x\"]\n\n1. e4 e5 2. Nf3 Nc6 *", MOVES)).toBeNull();
  });

  it("renvoie null si les coups ne correspondent pas à la partie analysée", () => {
    expect(extractClocks(CHESS_COM, MOVES.slice(0, 3))).toBeNull();
    expect(extractClocks(CHESS_COM, [{ ...MOVES[0], san: "d4" }, ...MOVES.slice(1)])).toBeNull();
  });

  it("ignore annotations, variantes et commentaires multiples", () => {
    const pgn = `[Event "x"]\n\n1. e4! {[%clk 0:05:00]} {bon} (1. d4 {[%clk 0:04:00]}) 1... e5+ {[%clk 0:04:59]} 2. Nf3 {[%clk 0:04:58]} Nc6 {[%clk 0:04:57]} *`;
    const clocks = extractClocks(pgn, MOVES);
    expect(clocks?.moves.map((move) => move.seconds)).toEqual([300, 299, 298, 297]);
  });

  it("laisse un coup sans pendule à null sans décaler les autres", () => {
    const pgn = `[Event "x"]\n\n1. e4 {[%clk 0:05:00]} e5 2. Nf3 {[%clk 0:04:58]} Nc6 {[%clk 0:04:57]} *`;
    expect(extractClocks(pgn, MOVES)?.moves.map((move) => move.seconds)).toEqual([300, null, 298, 297]);
  });

  it("accepte le roque en zéros", () => {
    const pgn = `[Event "x"]\n\n1. 0-0 {[%clk 0:05:00]} *`;
    expect(extractClocks(pgn, [{ san: "O-O", color: "w" }])?.moves[0].seconds).toBe(300);
  });
});

describe("inspectClocks", () => {
  it("explique l'absence de pendules dans le PGN", () => {
    const result = inspectClocks("[Event \"x\"]\n\n1. e4 e5 2. Nf3 Nc6 *", MOVES);
    expect(result.status).toBe("none");
    expect(result.clocks).toBeNull();
    expect(result.detail).toContain("pendules");
  });

  it("décrit un désaccord entre le PGN et l'analyse", () => {
    const count = inspectClocks(CHESS_COM, MOVES.slice(0, 3));
    expect(count.status).toBe("mismatch");
    expect(count.detail).toContain("4 coups");
    const notation = inspectClocks(CHESS_COM, [{ ...MOVES[0], san: "d4" }, ...MOVES.slice(1)]);
    expect(notation.status).toBe("mismatch");
    expect(notation.detail).toContain("demi-coup 1");
  });

  it("ignore les annotations isolées sans les compter comme des coups", () => {
    const pgn = `[Event "x"]\n\n1. e4 ! {[%clk 0:05:00]} e5 ?! {[%clk 0:04:59]} 2. Nf3 {[%clk 0:04:58]} Nc6 {[%clk 0:04:57]} *`;
    expect(inspectClocks(pgn, MOVES).status).toBe("ok");
  });

  it("accepte le format exact d'un export Chess.com", () => {
    const pgn = `[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2025.03.15"]\n[Round "-"]\n[White "Joueur1"]\n[Black "Adversaire"]\n[Result "1-0"]\n[CurrentPosition "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"]\n[Timezone "UTC"]\n[UTCDate "2025.03.15"]\n[UTCTime "10:00:00"]\n[TimeControl "600"]\n[Termination "Joueur1 won by resignation"]\n\n1. e4 {[%clk 0:09:59.9]} 1... e5 {[%clk 0:09:58.4]} 2. Nf3 {[%clk 0:09:57.7]} 2... Nc6 {[%clk 0:09:55.1]} 1-0\n`;
    const result = inspectClocks(pgn, MOVES, { TimeControl: "600" });
    expect(result.status).toBe("ok");
    expect(result.clocks?.initial).toBe(600);
    expect(result.clocks?.moves[3].seconds).toBeCloseTo(595.1, 5);
  });
});

describe("clockAfterPlies", () => {
  const clocks = extractClocks(CHESS_COM, MOVES, { TimeControl: "600+5" })!;

  it("donne le temps de départ avant le premier coup du joueur", () => {
    expect(clockAfterPlies(clocks, 0, "w")).toBe(600);
    expect(clockAfterPlies(clocks, 1, "b")).toBe(600);
  });

  it("donne la pendule du dernier coup de chaque joueur", () => {
    expect(clockAfterPlies(clocks, 1, "w")).toBeCloseTo(598.7, 5);
    expect(clockAfterPlies(clocks, 2, "b")).toBeCloseTo(597.1, 5);
    expect(clockAfterPlies(clocks, 3, "b")).toBeCloseTo(597.1, 5);
    expect(clockAfterPlies(clocks, 4, "w")).toBeCloseTo(590.2, 5);
    expect(clockAfterPlies(clocks, 99, "b")).toBe(570);
  });

  it("renvoie null quand le temps de départ est inconnu", () => {
    const noBase = extractClocks(CHESS_COM, MOVES)!;
    expect(clockAfterPlies(noBase, 0, "w")).toBeNull();
  });
});

describe("formatClock", () => {
  it("formate minutes, heures et dixièmes", () => {
    expect(formatClock(598.7)).toBe("9:58");
    expect(formatClock(600)).toBe("10:00");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(59.9)).toBe("0:59");
    expect(formatClock(9.8)).toBe("0:09.8");
    expect(formatClock(9.3)).toBe("0:09.3");
    expect(formatClock(0)).toBe("0:00.0");
  });

  it("ne plante pas sur une valeur invalide", () => {
    expect(formatClock(-1)).toBe("--:--");
    expect(formatClock(Number.NaN)).toBe("--:--");
  });
});
