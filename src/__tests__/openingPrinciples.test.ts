import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { setActiveLanguage } from "../i18n";
import { openingPrincipleNote } from "../lib/openingPrinciples";
import type { ReviewMove } from "../lib/types";

/** Moves of a game from SAN; `extra` completes the last one (best move, reply). */
function game(sans: string[], extra: Partial<ReviewMove> = {}): ReviewMove[] {
  const chess = new Chess();
  return sans.map((san, i) => {
    const fenBefore = chess.fen();
    const move = chess.move(san);
    const base: ReviewMove = {
      ply: i + 1, moveNumber: Math.floor(i / 2) + 1, color: move.color, san: move.san, uci: move.from + move.to + (move.promotion ?? ""),
      fenBefore, fenAfter: chess.fen(), evalBefore: 0, evalAfterForMover: -80, cpLoss: 80, classification: "inaccuracy", pv: [],
    } as ReviewMove;
    return i === sans.length - 1 ? { ...base, ...extra } : base;
  });
}

const last = (moves: ReviewMove[], faulty = true) => openingPrincipleNote(moves, moves.length - 1, faulty);

describe("openingPrincipleNote", () => {
  it("nomme la sortie prématurée de la dame chassée par la riposte", () => {
    const moves = game(["e4", "e5", "Qh5"], { refutationUci: "g8f6" });
    expect(last(moves)).toBe("Ouverture : sortie prématurée de la dame, Nf6 la chasse avec gain de temps. Chaque coup passé à fuir est un coup d'avance pour l'adversaire.");
  });

  it("se tait quand la riposte ne chasse pas la dame ou que le coup ne perd rien", () => {
    expect(last(game(["e4", "e5", "Qh5"], { refutationUci: "b8c6" }))).toBeNull();
    expect(last(game(["e4", "e5", "Qh5"], { refutationUci: "g8f6" }), false)).toBeNull();
  });

  it("signale le roque qui s'imposait", () => {
    const moves = game(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "a3"], { bestUci: "e1g1" });
    expect(last(game(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "a3", "Nf6", "h3"], { bestUci: "e1g1" }))).toBe("Ouverture : le petit roque s'imposait, ton coup laissait le roi au centre. Un roi au centre devient une cible dès que les colonnes s'ouvrent.");
    expect(last(moves.map((move, i) => (i === moves.length - 1 ? { ...move, bestUci: "d2d3" } : move)))).toBeNull();
  });

  it("nomme la perte de temps d'une pièce rejouée sans y être forcée", () => {
    const moves = game(["e4", "e5", "Nf3", "d6", "Ng5"]);
    expect(last(moves)).toBe("Ouverture : perte de temps, tu rejoues ton cavalier alors que ton cavalier b1, ton fou c1 et ton fou f1 ne sont pas encore sortis. Sortir une nouvelle pièce vaut mieux que rejouer la même.");
  });

  it("speaks English in English mode", () => {
    setActiveLanguage("en");
    try {
      expect(last(game(["e4", "e5", "Nf3", "d6", "Ng5"]))).toBe("Opening: loss of time, you move your knight again while your b1 knight, your c1 bishop and your f1 bishop have not moved yet. Developing a new piece beats moving the same one twice.");
    } finally {
      setActiveLanguage("fr");
    }
  });

  it("accepte qu'une pièce attaquée se replie", () => {
    expect(last(game(["e4", "e5", "Nf3", "d6", "Nc3", "Nc6", "Ng5"]))).toMatch(/perte de temps/);
    expect(last(game(["e4", "e5", "Nf3", "d6", "Nc3", "Bg4", "Ng5"]))).toBeNull();
    expect(last(game(["e4", "e5", "Nc3", "Nf6", "Nd5", "c6", "Nc3"]))).toBeNull();
  });

  it("juge un coup isolé (exercice) sans inventer de perte de temps", () => {
    const castle = game(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "a3", "Nf6", "h3"], { bestUci: "e1g1" });
    expect(openingPrincipleNote(castle.slice(-1), 0, true)).toBe("Ouverture : le petit roque s'imposait, ton coup laissait le roi au centre. Un roi au centre devient une cible dès que les colonnes s'ouvrent.");
    expect(openingPrincipleNote(game(["e4", "e5", "Nf3", "d6", "Ng5"]).slice(-1), 0, true)).toBeNull();
  });

  it("ne dit rien après l'ouverture", () => {
    const sans = ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng5"];
    expect(last(game(sans))).toBeNull();
  });
});
