import { beforeEach, describe, expect, it } from "vitest";
import { FAVORITES_KEY, loadFavorites, setTrapFavorites, subscribeFavorites, toggleTrapFavorite } from "../lib/favorites";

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

  it("stars several traps at once without duplicating those already starred, and clears them together", () => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify({ openings: [], traps: ["legal", "other"] }));
    expect(setTrapFavorites(["legal", "a", "b"], true).traps.sort()).toEqual(["a", "b", "legal", "other"]);
    expect(setTrapFavorites(["legal", "a", "b"], false).traps).toEqual(["other"]);
  });

  it("tells the subscribed screens about every star, until they leave", () => {
    let calls = 0;
    const leave = subscribeFavorites(() => { calls++; });
    toggleTrapFavorite("legal");
    setTrapFavorites(["a"], true);
    leave();
    toggleTrapFavorite("legal");
    expect(calls).toBe(2);
  });
});
