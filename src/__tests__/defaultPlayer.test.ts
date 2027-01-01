import { adoptDefaultPlayer, adoptSamplePlayer, getDefaultPlayer, getOwnPlayer, setDefaultPlayer } from "../lib/defaultPlayer";
import { SAMPLE_PLAYER } from "../lib/samplePgn";
import { resolvePlayerColor } from "../lib/diagnostic";

beforeEach(() => localStorage.clear());

describe("defaultPlayer", () => {
  it("n'a aucun pseudo tant qu'il n'est pas réglé, et ne devine aucune couleur", () => {
    expect(getDefaultPlayer()).toBe("");
    expect(resolvePlayerColor("Alice", "Bob", "")).toBeNull();
  });

  it("mémorise un autre pseudo et l'utilise pour trouver la couleur", () => {
    setDefaultPlayer("  Magnus  ");
    expect(getDefaultPlayer()).toBe("Magnus");
    expect(resolvePlayerColor("adversaire", "magnus", "")).toBe("b");
    expect(resolvePlayerColor("adversaire", "magnus_2", "")).toBeNull();
    expect(resolvePlayerColor("Joueur1", "adversaire", "")).toBeNull();
  });

  it("un import de compte donne son pseudo par défaut, sans écraser celui déjà réglé", () => {
    adoptDefaultPlayer(" Hikaru ");
    expect(getDefaultPlayer()).toBe("Hikaru");
    adoptDefaultPlayer("Magnus");
    expect(getDefaultPlayer()).toBe("Hikaru");
  });

  it("la partie d'exemple suit son camp perdant sans écraser un pseudo réglé, et cède la place au premier vrai compte", () => {
    setDefaultPlayer("Magnus");
    adoptSamplePlayer();
    expect(getDefaultPlayer()).toBe("Magnus");
    localStorage.clear();
    adoptSamplePlayer();
    expect(getDefaultPlayer()).toBe(SAMPLE_PLAYER);
    expect(resolvePlayerColor("Paul Morphy", SAMPLE_PLAYER, SAMPLE_PLAYER)).toBe("b");
    adoptDefaultPlayer("Hikaru");
    expect(getDefaultPlayer()).toBe("Hikaru");
  });

  it("the sample's side is followed but is not offered as the user's own username", () => {
    adoptSamplePlayer();
    expect(getDefaultPlayer()).toBe(SAMPLE_PLAYER);
    expect(getOwnPlayer()).toBe("");
    setDefaultPlayer("Magnus");
    expect(getOwnPlayer()).toBe("Magnus");
  });

  it("un champ vide efface le pseudo", () => {
    setDefaultPlayer("Magnus");
    setDefaultPlayer("  ");
    expect(getDefaultPlayer()).toBe("");
  });
});
