import { buildFamilies, findFamily, loadOpeningLines } from "../lib/openingBook";
import { FEATURED_FAMILIES, openingIdea, positionVerdict } from "../lib/openingIdeas";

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

describe("idées des ouvertures", () => {
  it("chaque famille rédigée existe dans la base Lichess", async () => {
    const families = buildFamilies(await loadOpeningLines());
    const missing = FEATURED_FAMILIES.filter((name) => findFamily(families, name)?.id !== name);
    expect(missing).toEqual([]);
    expect(openingIdea("Italian Game")).toBeTruthy();
    expect(openingIdea("Inconnue")).toBeNull();
  });
});
