import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchChessComRange } from "../lib/chesscom";

describe("chess.com over several months", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names the whole period searched, not its first month", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("")));
    await expect(fetchChessComRange("Someone", "2026-01-01", "2026-03-17")).rejects.toThrow(/“Someone”.*2026.*2026/);
  });

  it("counts skipped bot games inside the period only", async () => {
    const game = (event: string, date: string) => `[Event "${event}"]\n[Date "${date}"]\n\n1. e4 *\n`;
    const month = [game("vs Computer", "2026.03.01"), game("vs Computer", "2026.03.10"), game("Live Chess", "2026.03.12")].join("\n");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(month)));
    await expect(fetchChessComRange("Someone", "2026-03-05", "2026-03-17")).resolves.toMatchObject({ games: 1, skipped: 1 });
  });
});
