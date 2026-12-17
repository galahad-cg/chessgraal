import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchChessComRange } from "../lib/chesscom";

describe("chess.com over several months", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names the whole period searched, not its first month", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("")));
    await expect(fetchChessComRange("Someone", "2026-01-01", "2026-03-17")).rejects.toThrow(/“Someone”.*2026.*2026/);
  });
});
