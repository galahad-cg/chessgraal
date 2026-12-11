import { beforeEach, describe, expect, it } from "vitest";
import { FAVORITES_KEY, loadFavorites } from "../lib/favorites";

describe("loadFavorites", () => {
  beforeEach(() => localStorage.clear());

  it("drops a heart given to a collection of defences, which left the list, and keeps the others", () => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify({
      openings: [
        { color: "w", family: "Replies to 1.e4", variation: null },
        { color: "w", family: "Replies to 1.d4", variation: null },
        { color: "w", family: "Italian Game", variation: null },
      ],
      traps: ["legal"],
    }));
    expect(loadFavorites()).toEqual({ openings: [{ color: "w", family: "Italian Game", variation: null }], traps: ["legal"] });
  });
});
