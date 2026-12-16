import { clearAnalyses, hasValidAnalysis, saveAnalysis, type StoredAnalysis } from "../lib/analysisStore";
import { BACKUP_KEYS } from "../lib/backup";
import { addPgnToLibrary, clearAllData, findLibraryGame, loadLibrary, pruneOrphanAnalyses, removeLibraryDuplicates } from "../lib/library";
import type { ReviewResult } from "../lib/types";

const GAME_A = `[Event "A"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[Date "2025.01.01"]

1. e4 e5 2. Nf3 Nc6 1-0
`;
// Same game, other formatting (extra headers).
const GAME_A_REFORMATTED = `[Event "Autre"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[Date "2025.02.02"]
[Site "Chess.com"]

1. e4 e5 2. Nf3 Nc6 1-0
`;
const GAME_B = `[Event "B"]
[White "Alice"]
[Black "Bob"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1
`;

const fakeReview = { game: { moves: [{}], positions: ["a", "b"], headers: {} }, moves: [{}], evaluationsWhitePov: [0, 20], whiteAccuracy: 90, blackAccuracy: 80 } as unknown as ReviewResult;
const analysisOf = (gameId: string): StoredAnalysis => ({ gameId, createdAt: "2025-01-01T00:00:00Z", review: fakeReview });

beforeEach(() => { localStorage.clear(); clearAnalyses(); });

describe("library", () => {
  it("ajoute les parties valides et ignore le reste", () => {
    const added = addPgnToLibrary(`${GAME_A}\n[Event "Cassée"]\n\n1. e9 zz\n\n${GAME_B}`);
    expect(added).toHaveLength(2);
    expect(loadLibrary()).toHaveLength(2);
  });

  it("refuse un contenu sans partie valide", () => {
    expect(() => addPgnToLibrary("n'importe quoi")).toThrow();
  });

  it("ne réimporte pas une partie déjà présente, même reformatée", () => {
    addPgnToLibrary(GAME_A);
    expect(addPgnToLibrary(GAME_A_REFORMATTED)).toHaveLength(0);
    expect(loadLibrary()).toHaveLength(1);
  });

  it("retrouve une partie déjà présente à partir d'un PGN reformaté", () => {
    const [game] = addPgnToLibrary(GAME_A);
    expect(findLibraryGame(GAME_A_REFORMATTED)?.id).toBe(game.id);
    expect(findLibraryGame(GAME_B)).toBeUndefined();
  });

  it("extrait les en-têtes de la partie", () => {
    const [game] = addPgnToLibrary(GAME_B);
    expect(game).toMatchObject({ white: "Alice", black: "Bob", result: "0-1" });
  });

  it("retire les doublons en gardant la partie analysée", () => {
    localStorage.setItem(
      "chessgraal-library",
      JSON.stringify([
        { id: "new", date: "", white: "Alice", black: "Bob", result: "1-0", pgn: GAME_A },
        { id: "old", date: "", white: "Alice", black: "Bob", result: "1-0", pgn: GAME_A_REFORMATTED },
      ]),
    );
    expect(removeLibraryDuplicates((id) => id === "new")).toBe(1);
    expect(loadLibrary().map((game) => game.id)).toEqual(["new"]);
  });

  it("clearAllData erases every saved key but the settings, analyses included", async () => {
    const [game] = addPgnToLibrary(GAME_A);
    saveAnalysis(analysisOf(game.id));
    for (const key of BACKUP_KEYS) if (key !== "chessgraal-library" && key !== "chessgraal-analyses") localStorage.setItem(key, "x");
    localStorage.setItem("chessgraal-library-corrupt", "x");
    localStorage.setItem("chessgraal-native-voice-en-v1", "x");
    await clearAllData();
    expect(loadLibrary()).toEqual([]);
    expect(hasValidAnalysis(game.id)).toBe(false);
    expect(Object.keys(localStorage).filter((key) => key.startsWith("chessgraal-")).sort()).toEqual([
      "chessgraal-analysis-depth-v1",
      "chessgraal-native-voice-en-v1",
      "chessgraal-opening-vary-v1",
      "chessgraal-position-galahad-v1",
      "chessgraal-review-settings-v1",
    ]);
  });

  it("pruneOrphanAnalyses retire les analyses de parties disparues (localStorage vidé) et garde les autres", () => {
    const [kept] = addPgnToLibrary(GAME_A);
    saveAnalysis(analysisOf(kept.id));
    saveAnalysis(analysisOf("orpheline"));
    pruneOrphanAnalyses();
    expect(hasValidAnalysis(kept.id)).toBe(true);
    expect(hasValidAnalysis("orpheline")).toBe(false);
  });

  it("pruneOrphanAnalyses ne touche à rien si la liste stockée est illisible", () => {
    localStorage.setItem("chessgraal-library", "{\"pas\":\"une liste\"}");
    saveAnalysis(analysisOf("g1"));
    pruneOrphanAnalyses();
    expect(hasValidAnalysis("g1")).toBe(true);
  });
});
