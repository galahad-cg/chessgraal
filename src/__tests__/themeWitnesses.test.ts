import { describe, it, expect } from "vitest";
import { solutionThemes } from "../lib/hints";

/**
 * Witness puzzles: Lichess library puzzles (src/data/puzzles.json, id in the title) whose labelled motif
 * `solutionThemes` recognises today. They guard against a change of the detectors silently losing a motif.
 * fen = position after the opponent's setup move, line = the solution's moves.
 */
const WITNESSES: Record<string, Array<[id: string, fen: string, line: string[]]>> = {
  "back-rank": [
    ["0vTpF", "3r2k1/6p1/2R4p/b3p3/P7/1P2B3/5PPP/6K1 b - - 0 44", ["d8d1"]],
    ["03QVV", "2r3k1/p2p1ppp/b3p3/3pP3/8/1P4R1/Q4PPP/6K1 b - - 0 22", ["c8c1"]],
    ["15Fdq", "1k4r1/ppp5/7r/3n4/5p2/8/PBP1RKP1/4R3 w - - 0 29", ["e2e8", "g8e8", "e1e8"]],
  ],
  mate: [
    ["09p8L", "8/5R2/5p2/P5p1/4r3/4r1k1/6P1/3R2K1 b - - 17 42", ["e3e1", "d1e1", "e4e1"]],
    ["0hwpS", "r4rk1/p4ppp/3N4/4pq2/2Ppn3/8/PP1B1PPP/2RQ1K1R b - - 0 18", ["f5f2"]],
    ["07fRV", "8/6k1/3p1p2/p2B1Kn1/1p1PP1P1/1P6/P3R3/2r5 b - - 0 39", ["c1f1", "e2f2", "f1f2"]],
  ],
  smothered: [
    ["0DMIm", "r5rk/1p1qb1pp/p1np1n2/6N1/8/P1N5/BP3PPP/R1B3K1 w - - 0 20", ["g5f7"]],
    ["00A9Q", "2rq1rk1/1p3p1p/p1pn2p1/P1Np4/1P1PnP2/4P3/5PBP/R1Q3RK b - - 3 22", ["e4f2"]],
    ["0KBXr", "r2qr1nk/pppb2bp/2np2p1/4ppN1/3P1B2/2P1P2P/PP1NBPP1/2RQR1K1 w - - 0 13", ["g5f7"]],
  ],
  fork: [
    ["0RF7J", "4r1k1/1p4p1/pp6/3P4/PP2N1Np/2P2P1P/1q1Q2K1/8 b - - 2 36", ["b2d2", "e4d2", "e8e2", "g2f1", "e2d2"]],
    ["12lnh", "8/4k3/6K1/1R6/3p4/3P4/1Pb5/8 b - - 0 53", ["c2d3", "g6g5", "d3b5"]],
    ["1Ph7w", "8/p5pk/4N1rp/8/P7/7P/5KP1/8 w - - 2 37", ["e6f8", "h7g8", "f8g6"]],
  ],
  skewer: [
    ["0lF9z", "7R/5p2/1r3k2/8/5K2/8/8/8 w - - 16 68", ["h8h6","f6e7","h6b6"]],
    ["0RHPN", "5r2/pp2k3/4p3/6P1/8/1P3PK1/P2B4/8 w - - 1 53", ["d2b4","e7d7","b4f8"]],
    ["1bzcd", "1R6/pp3p2/2p3k1/3p4/3P1K1b/2P5/PP4r1/8 w - - 6 39", ["b8g8","g6f6","g8g2"]],
  ],
  discovered: [
    ["1X3G4", "3r2k1/1p3ppp/p7/2rB4/P4P2/8/1PP3PP/3R2K1 w - - 1 22", ["d5f7","g8f7","d1d8"]],
    ["0kQoW", "1rb3k1/1pNr1ppp/p4n2/5B2/8/8/PPP2PPP/2KR3R b - - 3 17", ["d7d1","h1d1","c8f5"]],
    ["1VkDq", "r2q1rk1/pb3ppp/1p1bp3/2p5/2P5/2NQ1N2/P4PPP/R1B2RK1 b - - 1 16", ["d6h2","f3h2","d8d3"]],
  ],
  promotion: [
    ["1M1PP", "8/8/8/5p2/P4Br1/6P1/R2p3P/2k2K2 b - - 1 39", ["g4f4","g3f4","d2d1q"]],
    ["0yoTp", "4k3/4P3/8/6B1/4P2p/5P1P/pr6/R4K2 b - - 0 44", ["b2b1","a1b1","a2b1q"]],
    ["15aUc", "6k1/P4p1p/6p1/r7/3R1P2/2p3P1/7P/6K1 w - - 1 39", ["d4d8","g8g7","a7a8q","a5a8","d8a8"]],
  ],
};

describe("solutionThemes : puzzles-témoins de la bibliothèque", () => {
  for (const [theme, puzzles] of Object.entries(WITNESSES)) {
    for (const [id, fen, line] of puzzles) {
      it(`${theme} : ${id}`, () => {
        expect(solutionThemes(fen, line[0], line)).toContain(theme);
      });
    }
  }
});
