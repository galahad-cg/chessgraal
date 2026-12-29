import { describe, expect, it } from "vitest";
import { retryPlaces, withRetry } from "../lib/sessionRetry";

type Item = { move: string; retry?: boolean };
const session = (letters: string): Item[] => [...letters].map((move) => ({ move }));
const show = (items: Item[]) => items.map((item) => (item.retry ? item.move.toUpperCase() : item.move)).join("");

describe("withRetry", () => {
  it("brings a failed position back after three other exercises", () => {
    expect(show(withRetry(session("abcdef"), 1))).toBe("abcdeBf");
  });

  it("puts it last when only two exercises are left, and leaves it for the next day below that", () => {
    expect(show(withRetry(session("abcd"), 1))).toBe("abcdB");
    expect(show(withRetry(session("abcd"), 2))).toBe("abcd");
    expect(show(withRetry(session("a"), 0))).toBe("a");
  });

  it("comes back once only, even when recorded twice or failed again", () => {
    const once = withRetry(session("abcdefgh"), 0);
    expect(show(once)).toBe("abcdAefgh");
    expect(withRetry(once, 0)).toBe(once);
    expect(withRetry(once, 4)).toBe(once);
  });

  it("keeps several failures in their order", () => {
    const items = withRetry(withRetry(session("abcdef"), 0), 1);
    expect(show(items)).toBe("abcdABef");
    expect(retryPlaces(items)).toEqual([4, 5]);
  });
});
