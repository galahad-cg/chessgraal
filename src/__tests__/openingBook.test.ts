import { Chess } from "chess.js";
import { buildFamilies, buildTree, familiesInGroup, familySide, findFamily, loadOpeningLines, mainDepth, mainMove, nameAt, namingMoves, nodeAt, openingGroup, parseOpeningLines, pickReply, recordOpeningStudy, loadOpeningStudy, studyId, studyStatus, dueStudies, variationOf } from "../lib/openingBook";
import { FEATURED_FAMILIES } from "../lib/openingIdeas";

const sample = parseOpeningLines([
  ["B20", "Sicilian Defense", "e4 c5"],
  ["B50", "Sicilian Defense: Modern Variations", "e4 c5 Nf3 d6"],
  ["B90", "Sicilian Defense: Najdorf Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"],
  ["B97", "Sicilian Defense: Najdorf Variation, Poisoned Pawn Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6"],
  ["B23", "Sicilian Defense: Closed", "e4 c5 Nc3"],
  ["C00", "French Defense", "e4 e6"],
]);

describe("livre d'ouvertures", () => {
  it("regroupe les lignes en familles et en variantes", () => {
    const families = buildFamilies(sample);
    expect(families.map((family) => family.id)).toEqual(["Sicilian Defense", "French Defense"]);
    expect(families[0].variations.map((variation) => variation.id).sort()).toEqual(["", "Closed", "Modern Variations", "Najdorf Variation"].sort());
    expect(variationOf("Sicilian Defense: Najdorf Variation, English Attack")).toBe("Najdorf Variation");
    expect(variationOf("Italian Game")).toBe("");
  });

  it("donne la position qui nomme l'ouverture, ou la variante choisie", () => {
    const [sicilian] = buildFamilies(sample);
    expect(namingMoves(sicilian, null)).toEqual(["e4", "c5"]);
    expect(namingMoves(sicilian, "")).toEqual(["e4", "c5"]);
    expect(namingMoves(sicilian, "Najdorf Variation").at(-1)).toBe("a6");
  });

  it("rejoue la position de chaque ouverture et variante de la base", async () => {
    for (const family of buildFamilies(await loadOpeningLines())) {
      for (const variation of [null, ...family.variations.map(({ id }) => id)]) {
        const chess = new Chess();
        chess.loadPgn(namingMoves(family, variation).join(" "), { strict: false });
        expect(chess.history()).toEqual(namingMoves(family, variation));
      }
    }
  });

  it("retrouve une famille malgré l'orthographe britannique ou la variante", () => {
    const families = buildFamilies(sample);
    expect(findFamily(families, "Sicilian Defence")?.id).toBe("Sicilian Defense");
    expect(findFamily(families, "Sicilian Defense: Najdorf Variation")?.id).toBe("Sicilian Defense");
    expect(findFamily(families, "Inconnue")).toBeNull();
  });

  it("propose le camp auquel appartient l'ouverture", async () => {
    const families = buildFamilies(await loadOpeningLines());
    const side = (name: string) => familySide(findFamily(families, name)!);
    expect(["Italian Game", "Four Knights Game", "London System", "King's Gambit", "King's Indian Attack"].map(side)).toEqual(["w", "w", "w", "w", "w"]);
    expect(["Sicilian Defense", "King's Indian Defense", "Queen's Gambit Declined", "King's Gambit Accepted", "Latvian Gambit"].map(side)).toEqual(["b", "b", "b", "b", "b"]);
  });

  it("construit l'arbre : le coup principal est celui que suivent le plus de lignes", () => {
    const root = buildTree(sample);
    expect(root.children.map((child) => child.san)).toEqual(["e4"]);
    const afterC5 = nodeAt(root, ["e4", "c5"])!;
    expect(afterC5.children.map((child) => child.san)).toEqual(["Nf3", "Nc3"]);
    expect(mainMove(afterC5)?.san).toBe("Nf3");
    expect(nodeAt(root, ["e4", "c5", "a3"])).toBeNull();
    expect(mainDepth(root)).toBe(14);
  });

  it("nomme la position par la ligne la plus précise déjà jouée", () => {
    const root = buildTree(sample);
    expect(nameAt(root, ["e4", "c5"])).toBe("Sicilian Defense");
    expect(nameAt(root, ["e4", "c5", "Nf3", "d6", "d4"])).toBe("Sicilian Defense: Modern Variations");
    expect(nameAt(root, ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"])).toBe("Sicilian Defense: Najdorf Variation");
  });

  it("tire la réponse de l'adversaire selon le poids des lignes", () => {
    const afterC5 = nodeAt(buildTree(sample), ["e4", "c5"])!;
    expect(pickReply(afterC5, () => 0)?.san).toBe("Nf3");
    expect(pickReply(afterC5, () => 0.99)?.san).toBe("Nc3");
    expect(pickReply(nodeAt(buildTree(sample), ["e4", "e6"])!)).toBeNull();
  });
});

describe("base d'ouvertures Lichess", () => {
  it("toutes les lignes sont jouables d'un bout à l'autre", async () => {
    const lines = await loadOpeningLines();
    expect(lines.length).toBeGreaterThan(3000);
    const broken = lines.filter((line) => {
      const chess = new Chess();
      try {
        line.moves.forEach((san) => chess.move(san));
        return false;
      } catch {
        return true;
      }
    });
    expect(broken.map((line) => line.name)).toEqual([]);
  }, 60_000);

  it("contient les grandes familles", async () => {
    const families = buildFamilies(await loadOpeningLines());
    for (const name of ["Sicilian Defense", "Italian Game", "Ruy Lopez", "French Defense", "Caro-Kann Defense", "Queen's Gambit Declined", "London System"]) expect(findFamily(families, name)).not.toBeNull();
  });
});

describe("suivi des ouvertures étudiées", () => {
  beforeEach(() => localStorage.clear());

  it("une séance sans faute prolonge l'intervalle, une faute le remet à zéro", () => {
    const id = studyId("w", "Italian Game", null);
    expect(id).toBe("w|Italian Game|*");
    const now = Date.UTC(2026, 10, 24);
    expect(studyStatus(loadOpeningStudy(), id, now)).toBe("new");
    recordOpeningStudy(id, { ok: true, hints: 0, solutionShown: false, seconds: null }, now);
    expect(studyStatus(loadOpeningStudy(), id, now)).toBe("due");
    expect(dueStudies(loadOpeningStudy(), now + 2 * 86_400_000)).toEqual([id]);
    recordOpeningStudy(id, { ok: true, hints: 0, solutionShown: false, seconds: null }, now + 2 * 86_400_000);
    expect(studyStatus(loadOpeningStudy(), id, now + 2 * 86_400_000)).toBe("solid");
    recordOpeningStudy(id, { ok: false, hints: 0, solutionShown: false, seconds: null }, now + 3 * 86_400_000);
    expect(loadOpeningStudy()[id].streak).toBe(0);
  });

  it("ignore un stockage corrompu", () => {
    localStorage.setItem("chessgraal-opening-study-v1", JSON.stringify({ x: 3, y: { streak: "a" } }));
    expect(loadOpeningStudy()).toEqual({});
  });

  it("classe une ouverture d'après le premier coup de chaque camp", () => {
    const groups = [["e4", "e5"], ["e4", "c5"], ["d4", "d5"], ["d4", "Nf6"], ["c4", "e5"], ["d4"]].map(openingGroup);
    expect(groups).toEqual(["open", "semi-open", "closed", "semi-closed", null, null]);
  });

  it("donne à chaque groupe de quoi remplir une séance, avec ses seules lignes", async () => {
    const families = buildFamilies(await loadOpeningLines()).filter(({ id }) => FEATURED_FAMILIES.includes(id));
    for (const group of ["open", "semi-open", "closed", "semi-closed"] as const) {
      const own = familiesInGroup(families, group);
      expect(own.length).toBeGreaterThanOrEqual(4);
      for (const { lines, variations } of own) {
        expect(lines.length).toBeGreaterThan(0);
        for (const { moves } of [...lines, ...variations.flatMap((variation) => variation.lines)]) expect(openingGroup(moves)).toBe(group);
      }
    }
  });
});
