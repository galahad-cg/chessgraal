import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import openingLines from "../data/openingLines.json";
import { bookContinuations, fenPositionKey,frenchOpeningName, withRecognizedOpenings, loadOpeningTable, matchOpening, theoryExitNote } from "../lib/openings";

const fensAfter = (sans: string[]) => {
  const chess = new Chess();
  return sans.map((san) => (chess.move(san), chess.fen()));
};

describe("matchOpening", () => {
  it("reconnaît une ouverture et le dernier coup de théorie", async () => {
    const table = await loadOpeningTable();
    const match = matchOpening(fensAfter(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "b4", "Bxb4"]), table);
    expect(match?.name).toMatch(/Evans Gambit/);
    expect(match?.eco).toBe("C51");
    expect(match?.lastTheoryPly).toBeGreaterThanOrEqual(7);
  });

  it("retrouve l'ouverture par transposition", async () => {
    const table = await loadOpeningTable();
    const direct = matchOpening(fensAfter(["d4", "d5", "c4", "e6"]), table);
    const transposed = matchOpening(fensAfter(["c4", "e6", "d4", "d5"]), table);
    expect(transposed?.name).toBe(direct?.name);
  });

  it("renvoie null pour un début inconnu et signale la sortie de théorie", async () => {
    const table = await loadOpeningTable();
    expect(matchOpening(fensAfter(["a4", "h5", "Ra3", "Rh6", "Rg3"]), table)?.lastTheoryPly ?? 0).toBeLessThan(5);
    const left = matchOpening(fensAfter(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "h3"]), table);
    expect(left?.name).toMatch(/Ruy Lopez/);
    expect(left!.lastTheoryPly).toBeLessThan(11);
  });
});

describe("theoryExitNote", () => {
  it("nomme l'ouverture quittée et les coups qui la prolongeaient", async () => {
    const table = await loadOpeningTable();
    const match = matchOpening(fensAfter(["e4", "e6", "d4", "d5", "e5", "h6"]), table)!;
    expect(match.lastTheoryPly).toBe(5);
    expect(match.continuations).toContain("c5");
    expect(match.continuations).not.toContain("h6");
    const note = theoryExitNote(match, false);
    expect(note).toMatch(/^L’adversaire quitte la théorie connue \(Défense française/);
    expect(note).toMatch(/continuent par .*c5/);
    expect(theoryExitNote({ ...match, continuations: [] }, true)).toMatch(/^Tu quittes la théorie connue \([^)]+\)\.$/);
  });
});

describe("frenchOpeningName", () => {
  it("leaves none of the usual English words in the names of the database", () => {
    const english = /\b(Variations?|Defense|Attack|Line|Opening|Game|Accepted|Declined|Deferred|Reversed|with|System|Trap|Countergambit|Counterattack)\b/;
    expect(openingLines.map(([, name]) => frenchOpeningName(name)).filter((name) => english.test(name))).toEqual([]);
  });

  it("traduit la famille et garde la variante", () => {
    expect(frenchOpeningName("Italian Game: Giuoco Piano")).toBe("Partie italienne : Giuoco Piano");
    expect(frenchOpeningName("Sicilian Defense")).toBe("Défense sicilienne");
    expect(frenchOpeningName("Alekhine Defense: Normal Variation")).toBe("Défense Alekhine : variante normale");
    expect(frenchOpeningName("Sicilian Defense: Dragon Variation, Yugoslav Attack")).toBe("Défense sicilienne : variante du Dragon, attaque yougoslave");
    expect(frenchOpeningName("Italian Game: Evans Gambit Accepted")).toBe("Partie italienne : gambit Evans accepté");
    expect(frenchOpeningName("Ruy Lopez: Closed, Steinitz Defense Deferred")).toBe("Partie espagnole (Ruy Lopez) : variante fermée, défense Steinitz différée");
    expect(frenchOpeningName("Van Geet Opening: Delayed Alapin Variation, with Nf3")).toBe("Ouverture Van Geet : variante Alapin différée, avec Cf3");
    expect(frenchOpeningName("English Opening: with .. d6")).toBe("Ouverture anglaise : avec ...d6");
    expect(frenchOpeningName("Nom inconnu: X")).toBe("Nom inconnu: X");
  });
});

describe("withRecognizedOpenings", () => {
  it("nomme les parties sans en-tête et respecte celles qui en ont un", async () => {
    const table = await loadOpeningTable();
    const chess = new Chess();
    const moves = ["e4", "c5", "Nf3", "d6"].map((san) => ({ move: { fenAfter: (chess.move(san), chess.fen()) } }));
    const [named, kept] = withRecognizedOpenings([{ opening: null, moves }, { opening: "Mon nom", moves }], table);
    expect(named.opening).toBe("Défense sicilienne");
    expect(kept.opening).toBe("Mon nom");
  });

  it("reconnaît l'ouverture d'un joueur dont les coups ne retombent pas sur la table (positions créées par l'adversaire)", async () => {
    const table = await loadOpeningTable();
    const chess = new Chess();
    // Black: only the positions after their own moves. After 2...Nc6 and 3...Bc5 the table knows the Italian Game; 3.Bc4 (opponent's move) is the position before 3...Bc5.
    const blackMoves = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"].flatMap((san, index) => {
      const fenBefore = chess.fen();
      chess.move(san);
      return index % 2 === 1 ? [{ move: { fenBefore, fenAfter: chess.fen() } }] : [];
    });
    const [named] = withRecognizedOpenings([{ opening: null, moves: blackMoves }], table);
    expect(named.opening).toBe("Partie italienne");
  });
});

describe("bookContinuations", () => {
  it("rend les mêmes coups, dans le même ordre, que les coups verbeux de chess.js", async () => {
    const table = await loadOpeningTable();
    const reference = (fen: string) => new Chess(fen).moves({ verbose: true }).filter((move) => table[fenPositionKey(move.after)]).map((move) => move.san);
    // Positions of the table (completed into valid FENs), a regular sample to stay fast.
    const keys = Object.keys(table).filter((_, i) => i % 40 === 0);
    expect(keys.length).toBeGreaterThan(50);
    let nonEmpty = 0;
    for (const key of keys) {
      const fen = `${key} 0 1`;
      const expected = reference(fen);
      if (expected.length) nonEmpty++;
      expect([key, bookContinuations(fen, table)]).toEqual([key, expected]);
    }
    expect(nonEmpty).toBeGreaterThan(10);
  });
});
