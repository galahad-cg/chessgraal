import { buildFamilies, findFamily, loadOpeningLines } from "../lib/openingBook";
import { FEATURED_FAMILIES, gambitNote, openingIdea, positionVerdict } from "../lib/openingIdeas";

describe("verdict de Stockfish sur la position", () => {
  it("distingue égalité, avantage léger, net et décisif, du point de vue du joueur", () => {
    expect(positionVerdict(10)).toMatch(/égale|equal/);
    expect(positionVerdict(60)).toMatch(/léger avantage pour toi|slightly better for you/);
    expect(positionVerdict(-60)).toMatch(/léger avantage pour l'adversaire|slightly better for your opponent/);
    expect(positionVerdict(180)).toMatch(/net|clearly/);
    expect(positionVerdict(-400)).toMatch(/décisif|decisive/);
  });

  it("traite le mat à part, jamais comme des pions", () => {
    expect(positionVerdict(99990)).toMatch(/mat|mate/);
    expect(positionVerdict(-99990)).toMatch(/mat|mate/);
  });
});

describe("note de gambit en fin de ligne", () => {
  // 1.e4 c6 2.Nf3 d5 3.d3 dxe4 4.Ng5: White has given a pawn.
  const dinic = "rnbqkbnr/pp2pppp/2p5/6N1/4p3/3P4/PPP2PPP/RNBQKB1R b KQkq - 1 4";
  it("explique le matériel donné exprès, pour le camp qui est en retard", () => {
    expect(gambitNote(dinic, "w", "Ng5")).toMatch(/gambit/);
    expect(gambitNote(dinic, "b", "Ng5")).toBe("");
  });
  it("se tait quand le matériel est égal ou quand la ligne s'arrête sur une prise", () => {
    expect(gambitNote("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "w")).toBe("");
    expect(gambitNote(dinic, "w", "dxe4")).toBe("");
  });
  it("ne contient aucun point-virgule", () => {
    expect(gambitNote(dinic, "w")).not.toContain(";");
  });
});

describe("idées des ouvertures", () => {
  it("chaque famille rédigée existe dans la base Lichess", async () => {
    const families = buildFamilies(await loadOpeningLines());
    const missing = FEATURED_FAMILIES.filter((name) => findFamily(families, name)?.id !== name);
    expect(missing).toEqual([]);
    expect(openingIdea("Italian Game")).toBeTruthy();
    expect(openingIdea("Inconnue")).toBeNull();
  });
});
