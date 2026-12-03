import { beforeEach, describe, expect, it } from "vitest";
import { forgetOpenedGames, loadOpenedGames, markGameOpened } from "../lib/openedGames";

describe("openedGames", () => {
  beforeEach(() => localStorage.clear());

  it("au premier appel, les parties déjà analysées comptent comme ouvertes", () => {
    expect([...loadOpenedGames(["a", "b"])].sort()).toEqual(["a", "b"]);
    // An analysis done afterwards is not in the set: it is new.
    expect(loadOpenedGames(["a", "b", "c"]).has("c")).toBe(false);
  });

  it("ouvrir une partie avant tout passage par la bibliothèque n'érige pas les autres en nouvelles", () => {
    markGameOpened("c", ["a", "b", "c"]);
    expect([...loadOpenedGames(["a", "b", "c", "d"])].sort()).toEqual(["a", "b", "c"]);
  });

  it("markGameOpened ajoute la partie sans doublon", () => {
    loadOpenedGames(["a"]);
    markGameOpened("b");
    markGameOpened("b");
    expect([...loadOpenedGames([])].sort()).toEqual(["a", "b"]);
  });

  it("une valeur illisible est traitée comme rien d'enregistré", () => {
    localStorage.setItem("chessgraal-opened-games-v1", "{pas du json");
    expect([...loadOpenedGames(["x"])]).toEqual(["x"]);
  });

  it("forgetOpenedGames efface le suivi", () => {
    loadOpenedGames(["a"]);
    forgetOpenedGames();
    expect(localStorage.getItem("chessgraal-opened-games-v1")).toBeNull();
  });
});
