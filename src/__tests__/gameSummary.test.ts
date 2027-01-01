import { describe, expect, it } from "vitest";
import { countMoves, dateMatchesQuery, dayLabel, formatCadence, formatEnding, monthLabel, recordOf, resignedKingSquare, summarizeGame } from "../lib/gameSummary";
import type { LibraryGame } from "../lib/library";

const pgn = `[Event "Live Chess"]
[White "Player1"]
[Black "Opponent1"]
[Result "0-1"]
[WhiteElo "1200"]
[BlackElo "1250"]
[TimeControl "900+10"]
[Termination "Opponent1 a gagné par échec et mat"]

1. e4 {[%clk 0:15:00]} 1... e5 {[%clk 0:15:00]} 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 0-1`;

const game = (patch: Partial<LibraryGame> = {}): LibraryGame => ({ id: "a", date: "2025.03.15", white: "Player1", black: "Opponent1", result: "0-1", pgn, ...patch });

describe("summarizeGame", () => {
  it("décrit la partie du point de vue du joueur suivi", () => {
    expect(summarizeGame(game(), "player1")).toEqual({ side: "w", outcome: "loss", opponent: "Opponent1", opponentElo: "1250", cadence: "15+10", ending: "Mat", moves: 4 });
    expect(summarizeGame(game({ white: "Opponent1", black: "Player1" }), "Player1")).toMatchObject({ side: "b", outcome: "win", opponent: "Opponent1", opponentElo: "1200" });
  });

  it("reste neutre sans joueur suivi ou s'il n'a pas joué", () => {
    expect(summarizeGame(game(), "")).toMatchObject({ side: null, outcome: "finished", opponent: "", opponentElo: "" });
    expect(summarizeGame(game(), "Player")).toMatchObject({ side: null, outcome: "finished" });
    expect(summarizeGame(game(), "Personne")).toMatchObject({ side: null, outcome: "finished" });
  });

  it("garde nulle et partie en cours, quel que soit le joueur", () => {
    expect(summarizeGame(game({ result: "1/2-1/2" }), "Player1").outcome).toBe("draw");
    expect(summarizeGame(game({ result: "*" }), "Player1").outcome).toBe("open");
  });

  it("ignore un Elo absent ou inconnu", () => {
    expect(summarizeGame(game({ pgn: pgn.replace('"1250"', '"?"') }), "Player1").opponentElo).toBe("");
  });
});

describe("formats", () => {
  it("écrit la cadence en minutes", () => {
    expect(formatCadence("900+10")).toBe("15+10");
    expect(formatCadence("600")).toBe("10+0");
    expect(formatCadence("90+1")).toBe("1.5+1");
    expect(formatCadence("1/86400")).toBe("1 j");
    expect(formatCadence("-")).toBe("");
  });

  it("résume la fin de partie en français et en anglais", () => {
    expect(formatEnding("Player1 a gagné par abandon")).toBe("Abandon");
    expect(formatEnding("Partie nulle par pat")).toBe("Pat");
    expect(formatEnding("Player1 won by checkmate")).toBe("Mat");
    expect(formatEnding("Time forfeit")).toBe("Temps");
    expect(formatEnding("Normal")).toBe("");
  });

  it("compte les coups sans se tromper sur les horloges ni les en-têtes", () => {
    expect(countMoves(pgn)).toBe(4);
    expect(countMoves('[Date "2025.03.15"]\n\n*')).toBe(0);
  });

  it("nomme le mois et le jour, ou le signale inconnu", () => {
    expect(monthLabel("2025.03.15")).toBe("Mars 2025");
    expect(monthLabel("????.??.??")).toBe("Date inconnue");
    expect(dayLabel("2025.03.15")).toBe("15 mars");
    expect(dayLabel("2025.03.15", true)).toBe("15 mars 2025");
    expect(dayLabel("????.??.??")).toBe("-");
  });

  it("trouve une date cherchée comme elle se lit", () => {
    const matches = (query: string, date = "2026.11.13") => dateMatchesQuery(date, query);
    for (const query of ["13 nov", "13 nov.", "13 Novembre", "novembre", "nov 2026", "novembre 2026", "13/11", "13-11", "13/11/2026", "13-11-2026", "11/2026"]) expect(matches(query), query).toBe(true);
    for (const query of ["3 nov", "3/11", "3-11", "1-0", "0-1", "14 nov", "13/10", "octobre", "2025"]) expect(matches(query), query).toBe(false);
    for (const query of ["1er févr", "1 fevrier", "1/2", "01/02/2026"]) expect(matches(query, "2026.02.01"), query).toBe(true);
    expect(matches("aout", "2026-08-05")).toBe(true);
    expect(matches("nov", "????.??.??")).toBe(false);
  });

  it("additionne le bilan", () => {
    expect(recordOf(["win", "win", "loss", "draw", "open", "finished"])).toEqual({ win: 2, loss: 1, draw: 1 });
  });
});

describe("resignedKingSquare", () => {
  const fen = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4";
  it("trouve le roi du camp qui abandonne (Chess.com)", () => {
    expect(resignedKingSquare({ Result: "1-0", Termination: "Alice won by resignation" }, "O-O", fen)).toBe("e8");
    expect(resignedKingSquare({ Result: "0-1", Termination: "Bob a gagné par abandon" }, "O-O", fen)).toBe("g1");
  });
  it("déduit l'abandon d'une fin “Normal” sans mat (Lichess)", () => {
    expect(resignedKingSquare({ Result: "1-0", Termination: "Normal" }, "O-O", fen)).toBe("e8");
    expect(resignedKingSquare({ Result: "1-0", Termination: "Normal" }, "Qxf7#", fen)).toBeNull();
  });
  it("ignore le temps, les nulles et les parties en cours", () => {
    expect(resignedKingSquare({ Result: "1-0", Termination: "Alice won on time" }, "O-O", fen)).toBeNull();
    expect(resignedKingSquare({ Result: "1/2-1/2", Termination: "Normal" }, "O-O", fen)).toBeNull();
    expect(resignedKingSquare({ Result: "*" }, "O-O", fen)).toBeNull();
  });
});
