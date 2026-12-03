import { BACKUP_KEYS, createBackup, restoreBackup } from "../lib/backup";

beforeEach(() => localStorage.clear());

describe("backup", () => {
  it("restitue les données exportées", async () => {
    localStorage.setItem("chessgraal-library", JSON.stringify([{ id: "1" }]));
    localStorage.setItem("chessgraal-analysis-depth-v1", "16");
    const backup = createBackup();
    localStorage.clear();
    expect(await restoreBackup(backup)).toBe(2);
    expect(localStorage.getItem("chessgraal-library")).toBe('[{"id":"1"}]');
    expect(localStorage.getItem("chessgraal-analysis-depth-v1")).toBe("16");
  });

  it("n'exporte pas le cache d'évaluations", () => {
    localStorage.setItem("chessgraal-engine-evaluation-cache-v2", "{}");
    expect(JSON.parse(createBackup()).data).toEqual({});
    expect(BACKUP_KEYS).not.toContain("chessgraal-engine-evaluation-cache-v2");
  });

  it("conserve les clés absentes du fichier", async () => {
    localStorage.setItem("chessgraal-history", "[]");
    const content = JSON.stringify({ app: "chessgraal-backup", version: 1, exportedAt: "", data: { "chessgraal-library": "[]" } });
    await restoreBackup(content);
    expect(localStorage.getItem("chessgraal-history")).toBe("[]");
  });

  it("refuse un fichier étranger sans rien écrire", async () => {
    await expect(restoreBackup("pas du json")).rejects.toThrow();
    await expect(restoreBackup(JSON.stringify({ hello: 1 }))).rejects.toThrow();
    expect(localStorage.length).toBe(0);
  });

  it("valide toutes les clés avant d'écrire", async () => {
    const content = JSON.stringify({
      app: "chessgraal-backup",
      version: 1,
      exportedAt: "",
      data: { "chessgraal-library": "[]", "chessgraal-history": "{cassé" },
    });
    await expect(restoreBackup(content)).rejects.toThrow();
    expect(localStorage.getItem("chessgraal-library")).toBeNull();
  });

  it("annule toute la restauration si une écriture échoue", async () => {
    localStorage.setItem("chessgraal-library", '["ancien"]');
    const content = JSON.stringify({
      app: "chessgraal-backup",
      version: 1,
      exportedAt: "",
      data: { "chessgraal-library": '["nouveau"]', "chessgraal-history": "[]" },
    });
    const realSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === "chessgraal-history") throw new Error("quota");
      realSetItem.call(this, key, value);
    });
    try {
      await expect(restoreBackup(content)).rejects.toThrow(/annulée/);
    } finally {
      vi.restoreAllMocks();
    }
    expect(localStorage.getItem("chessgraal-library")).toBe('["ancien"]');
    expect(localStorage.getItem("chessgraal-history")).toBeNull();
  });

  it("refuse une version plus récente", async () => {
    const content = JSON.stringify({ app: "chessgraal-backup", version: 99, exportedAt: "", data: { "chessgraal-library": "[]" } });
    await expect(restoreBackup(content)).rejects.toThrow(/plus récente/);
  });
});
