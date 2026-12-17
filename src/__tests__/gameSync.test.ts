import { beforeEach, describe, expect, it, vi } from "vitest";
import { setDefaultPlayer } from "../lib/defaultPlayer";
import { accountsFor, forgetSyncAccount, loadSyncAccounts, loadSyncChoice, rememberDefaultPlayerAccount, rememberSyncAccount, saveSyncChoice, syncAccount, syncRange } from "../lib/gameSync";

const NOW = Date.parse("2026-11-20T10:00:00Z");

beforeEach(() => localStorage.clear());

describe("comptes retenus", () => {
  it("retient un compte par site et l'oublie", () => {
    rememberSyncAccount("chesscom", " moi ", "2026-11-01");
    rememberSyncAccount("chesscom", "autre", "2026-11-10");
    rememberSyncAccount("lichess", "moi", "2026-11-10");
    expect(loadSyncAccounts().map((account) => `${account.site}:${account.username}`)).toEqual(["chesscom:autre", "lichess:moi"]);
    // The site imported from last comes last: the import screen opens on it.
    rememberSyncAccount("chesscom", "autre", "2026-11-11");
    expect(loadSyncAccounts().at(-1)?.site).toBe("chesscom");
    forgetSyncAccount("chesscom");
    expect(loadSyncAccounts()).toHaveLength(1);
  });

  it("garde la plateforme choisie et retombe sur tous les comptes si elle n'en a plus", () => {
    expect(loadSyncChoice()).toBe("all");
    rememberSyncAccount("chesscom", "moi", "2026-11-10");
    rememberSyncAccount("lichess", "moi", "2026-11-10");
    saveSyncChoice("lichess");
    expect(loadSyncChoice()).toBe("lichess");
    expect(accountsFor("lichess").map((account) => account.site)).toEqual(["lichess"]);
    expect(accountsFor("all")).toHaveLength(2);
    forgetSyncAccount("lichess");
    expect(accountsFor("lichess").map((account) => account.site)).toEqual(["chesscom"]);
  });
});

describe("pseudo des réglages", () => {
  it("sans compte retenu, “Récupérer” prend le pseudo réglé sur Chess.com (dernier mois)", () => {
    expect(rememberDefaultPlayerAccount("chesscom", NOW)).toBe(false);
    expect(loadSyncAccounts()).toEqual([]);
    setDefaultPlayer(" moi ");
    expect(rememberDefaultPlayerAccount("chesscom", NOW)).toBe(true);
    expect(rememberDefaultPlayerAccount("lichess", NOW)).toBe(true);
    expect(loadSyncAccounts()).toEqual([
      { site: "chesscom", username: "moi", syncedUntil: "2026-10-20" },
      { site: "lichess", username: "moi", syncedUntil: "2026-10-20" },
    ]);
  });
});

describe("syncRange", () => {
  it("reprend la veille du dernier jour récupéré, un mois au plus", () => {
    const account = { site: "chesscom" as const, username: "moi", syncedUntil: "2026-11-18" };
    expect(syncRange(account, NOW)).toEqual({ from: "2026-11-17", to: "2026-11-20" });
    expect(syncRange({ ...account, syncedUntil: "2024-01-01" }, NOW)).toEqual({ from: "2026-10-20", to: "2026-11-20" });
  });
});

describe("syncAccount", () => {
  it("relit la période, accepte une période vide et avance la date", async () => {
    rememberSyncAccount("lichess", "moi", "2026-11-18");
    const lichess = vi.fn().mockResolvedValue({ pgn: "", games: 0 });
    const result = await syncAccount(loadSyncAccounts()[0], NOW, { lichess, chesscom: vi.fn() });
    expect(result.games).toBe(0);
    expect(lichess).toHaveBeenCalledWith("moi", "2026-11-17", "2026-11-20", undefined, true);
    expect(loadSyncAccounts()[0].syncedUntil).toBe("2026-11-20");
  });

  it("n'avance pas la date en cas d'erreur", async () => {
    rememberSyncAccount("chesscom", "moi", "2026-11-18");
    const chesscom = vi.fn().mockRejectedValue(new Error("réseau"));
    await expect(syncAccount(loadSyncAccounts()[0], NOW, { chesscom, lichess: vi.fn() })).rejects.toThrow("réseau");
    expect(loadSyncAccounts()[0].syncedUntil).toBe("2026-11-18");
  });
});
