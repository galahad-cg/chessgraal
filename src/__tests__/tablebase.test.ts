import { afterEach, describe, expect, it, vi } from "vitest";
import { clearTablebaseCache, fetchTablebase, inTablebase, parseTablebase } from "../lib/tablebase";

const KPK = "8/8/8/8/8/4k3/4P3/4K3 w - - 0 1";

const response = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 429, json: () => Promise.resolve(body) } as Response);

describe("tables de finales", () => {
  afterEach(() => clearTablebaseCache());

  it("ne couvre que 7 pièces au plus, sans droit de roque", () => {
    expect(inTablebase(KPK)).toBe(true);
    expect(inTablebase("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toBe(false);
    expect(inTablebase("r3k3/8/8/8/8/8/8/4K2R w Kq - 0 1")).toBe(false);
    expect(inTablebase("8/pppp4/8/8/8/8/PPPP4/4K2k w - - 0 1")).toBe(false); // 10 pieces
  });

  it("traduit les catégories et inverse le résultat de chaque coup pour celui qui le joue", () => {
    const result = parseTablebase({
      category: "win",
      dtm: 43,
      moves: [
        { uci: "e1d2", san: "Kd2", category: "loss", dtm: -42 },
        { uci: "e1f1", san: "Kf1", category: "cursed-win", dtm: null },
        { uci: "e2e4", san: "e4", category: "syzygy-win", dtm: null },
      ],
    });
    expect(result).toMatchObject({ outcome: "win", mateIn: 22 });
    expect(result!.moves).toEqual([
      { uci: "e1d2", san: "Kd2", outcome: "win", mateIn: 22 },
      { uci: "e1f1", san: "Kf1", outcome: "draw", mateIn: null },
      { uci: "e2e4", san: "e4", outcome: "loss", mateIn: null },
    ]);
    expect(parseTablebase({ category: "unknown" })).toBeNull();
  });

  it("un coup qui mate compte pour un coup", () => {
    const result = parseTablebase({ category: "win", dtm: 1, moves: [{ uci: "h7h8", san: "h8=Q#", category: "loss", checkmate: true, dtm: 0 }] });
    expect(result!.moves[0]).toMatchObject({ outcome: "win", mateIn: 1 });
  });

  it("une seule requête par position, et rien demandé hors des tables", async () => {
    const fetcher = vi.fn(() => response({ category: "draw", dtm: null, moves: [] }));
    const first = await fetchTablebase(KPK, fetcher as unknown as typeof fetch);
    await fetchTablebase(KPK.replace("0 1", "3 9"), fetcher as unknown as typeof fetch);
    expect(first?.outcome).toBe("draw");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain("fen=8%2F8%2F8%2F8%2F8%2F4k3%2F4P3%2F4K3%20w%20-%20-");
    expect(await fetchTablebase("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", fetcher as unknown as typeof fetch)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("une erreur n'est pas gardée en cache", async () => {
    const fetcher = vi.fn().mockReturnValueOnce(response({}, false)).mockReturnValueOnce(response({ category: "win", dtm: 3, moves: [] }));
    await expect(fetchTablebase(KPK, fetcher)).rejects.toThrow();
    expect((await fetchTablebase(KPK, fetcher))?.outcome).toBe("win");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
