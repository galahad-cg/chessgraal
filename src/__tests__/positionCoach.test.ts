import { Chess } from "chess.js";
import { replyThreatens } from "../lib/hints";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { act, fireEvent, render, renderHook } from "@testing-library/react";
import PositionCoach, { coachInfoFor, isMateText, reviewCoachInput, usePositionCoach, withoutMove, type PositionCoachInfo } from "../components/PositionCoach";
import type { EngineEval, ReviewMove } from "../lib/types";
import { forgetReadTexts, setTextTyping } from "../components/training/ExerciseFeedback";

beforeEach(() => { forgetReadTexts(); setTextTyping(true); });
afterEach(() => setTextTyping(false));

const FEN = "4rk2/p1pQ1pp1/np5p/1N6/2P5/P5P1/5PKP/4qR2 w - - 0 21";
const ev = (scoreCp: number, pv: string[], mate: number | null = null): EngineEval => ({ scoreCp, mate, pv, depth: 12 } as EngineEval);
const best = ev(672, ["f1e1", "c8e8"]);
const second = ev(270, ["b5d6", "e8e7"]);
const weak = ev(-157, ["h2h3", "e1e4"]);

describe("Galahad dans le Bilan", () => {
  const move = {
    color: "w", classification: "blunder", uci: "h2h3", fenBefore: FEN, fenAfter: "4rk2/p1pQ1pp1/np5p/1N6/2P5/P5PP/5PK1/4qR2 b - - 0 21",
    evalBefore: 672, evalBeforeMate: null, evalAfterForMover: -157, evalAfterMate: null, refutationUci: "e1e4", pv: ["f1e1", "c8e8"],
  } as unknown as ReviewMove;
  const coach = (reviewed: ReviewMove, playerColor: "w" | "b") => renderHook(() => usePositionCoach(reviewCoachInput(reviewed, 12, playerColor))).result.current!;

  it("coup du joueur : verdict de l’analyse, écart et menace", () => {
    const info = coach(move, "w");
    expect(info).toMatchObject({ playedByOpponent: false, verdict: "blunder" });
    expect(info.gapText).toMatch(/(?:ta|une|la) position/);
    const text = render(createElement(PositionCoach, { info, coachStyle: "merlin", white: true })).container.textContent ?? "";
    expect(text).toMatch(/Mais l’adversaire peut répondre : De4\+, met sa dame.*Meilleur coup/);
    // The score is already on the evaluation bar and in the variations: the bubble does not repeat it.
    expect(text).not.toMatch(/ta position/);
  });

  it("coup adverse : écrit à la 3e personne, suivi de la réponse du joueur", () => {
    const info = coach(move, "b");
    expect(info).toMatchObject({ playedByOpponent: true, opponentMoves: false });
    expect(info.gapText).toMatch(/(?:sa|une|la) position/);
    const text = render(createElement(PositionCoach, { info, coachStyle: "merlin", white: true })).container.textContent;
    expect(text).toMatch(/Meilleur coup : Txe1/);
    expect(text).not.toMatch(/Coup de l’adversaire|Ta meilleure réponse/);
  });

  it("sans réfutation enregistrée : le verdict et l’écart restent", () => {
    const info = coach({ ...move, refutationUci: undefined }, "w");
    expect(info).toMatchObject({ first: null, verdict: "blunder" });
    expect(info.gapText).toMatch(/(?:ta|une|la) position/);
  });

  it("annonce le mat au-delà d’un coup", () => {
    expect(coach({ ...move, evalAfterMate: 3 }, "w").mateIn).toBe(3);
    expect(coach({ ...move, evalAfterMate: 1 }, "w").mateIn).toBeNull();
  });
});

describe("usePositionCoach : écart de score", () => {
  it("variante moins bonne : meilleur coup et écart chiffré", () => {
    const { result } = renderHook(() => usePositionCoach({ fen: FEN, lines: [best, second, weak], selected: 2 }));
    expect(result.current?.gapText).toMatch(/^Meilleur coup : Rxe1/);
    expect(result.current?.gapText).toMatch(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) gagnante. (?:Ici|Là), elle bascule et devient moins bonne\./);
  });

  it("meilleure variante : pas d'écart", () => {
    const { result } = renderHook(() => usePositionCoach({ fen: FEN, lines: [best, second], selected: 0 }));
    expect(result.current?.gapText).toBeNull();
  });

  it("variante en mat : pas de comparaison en centipions", () => {
    const { result } = renderHook(() => usePositionCoach({ fen: FEN, lines: [ev(100000, ["f1e1"], 2), weak], selected: 1 }));
    expect(result.current?.gapText).toBeNull();
  });

  it("coup joué moins bon que la référence d'avant le coup", () => {
    // After h3 (Black to move), Black's best continuation is worth +157 for them; before the move, White had +672.
    const after = "4rk2/p1pQ1pp1/np5p/1N6/2P5/P5PP/5PK1/4qR2 b - - 0 21";
    const { result } = renderHook(() => usePositionCoach({
      fen: after, lines: [ev(157, ["e1e4"])], selected: null, played: { fenBefore: FEN, uci: "h2h3" }, reference: best,
    }));
    expect(result.current?.gapText).toMatch(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) gagnante. (?:Ici|Là), elle bascule et devient moins bonne\./);
    expect(result.current?.verdict).toMatch(/inaccuracy|mistake|blunder/);
  });

  it("après le coup joué, “À présent” parle de l'adversaire à la 3e personne", () => {
    const after = "4rk2/p1pQ1pp1/np5p/1N6/2P5/P5PP/5PK1/4qR2 b - - 0 21";
    const { result } = renderHook(() => usePositionCoach({
      fen: after, lines: [ev(157, ["e1f1", "g2f1"])], selected: null, played: { fenBefore: FEN, uci: "h2h3" }, reference: best,
    }));
    expect(result.current?.opponentMoves).toBe(true);
    expect(result.current?.first).toBe("Qxf1+ pour capturer une tour.");
    expect(result.current?.reply).toBe("Réponse : Kxf1 pour capturer une dame.");
    expect(result.current?.reply).not.toContain("ta dame");
  });

  it("premier coup d'une variante : badge de verdict par rapport à la meilleure ligne", () => {
    const { result } = renderHook(() => usePositionCoach({ fen: FEN, lines: [best, second, weak], selected: 2, ply: 1 }));
    expect(result.current?.verdictUci).toBe(weak.pv[0]);
    expect(result.current?.verdict).toMatch(/inaccuracy|mistake|blunder/);
    const top = renderHook(() => usePositionCoach({ fen: FEN, lines: [best, second, weak], selected: 0, ply: 1 })).result.current;
    expect(top?.verdictUci).toBe(best.pv[0]);
    expect(top?.verdict).toMatch(/best|excellent|good|great/);
  });

  it("coup joué = meilleur coup : pas d'écart", () => {
    const { result } = renderHook(() => usePositionCoach({
      fen: FEN, lines: [ev(-672, ["c8e8"])], selected: null, played: { fenBefore: FEN, uci: "f1e1" }, reference: best,
    }));
    expect(result.current?.gapText ?? null).toBeNull();
  });
});

describe("usePositionCoach : variante parcourue", () => {
  const lines = [best, ev(270, ["b5d6", "e1e7", "d7e8", "f8e8"]), weak];

  it("commente le demi-coup affiché, sans annoncer la réponse qui arrive au demi-coup suivant", () => {
    const { result } = renderHook(() => usePositionCoach({ fen: FEN, lines, selected: 1, ply: 2 }));
    expect(result.current?.step).toBe(2);
    expect(result.current?.verdict).toBe("best");
    expect(result.current?.verdictUci).toBe("e1e7");
    expect(result.current?.first).toMatch(/^Qe7/);
    expect(result.current?.reply).toBeNull();
    expect(result.current?.replyUci).toBeNull();
    expect(result.current?.gapText).toBeNull();
  });

  it("n’annonce pas non plus le dernier coup de la variante", () => {
    const line = ev(270, ["b5d6", "e1e7", "d7e8", "e7e8"]);
    expect(renderHook(() => usePositionCoach({ fen: FEN, lines: [best, line], selected: 1, ply: 3 })).result.current?.reply).toBeNull();
  });

  it("retourne le point de vue quand le coup commenté est celui de l'adversaire", () => {
    const own = renderHook(() => usePositionCoach({ fen: FEN, lines, selected: 1, ply: 1 })).result.current;
    const opp = renderHook(() => usePositionCoach({ fen: FEN, lines, selected: 1, ply: 2 })).result.current;
    expect(own?.opponentMoves).toBe(false);
    expect(opp?.opponentMoves).toBe(true);
    // Qe7 parries the mate on f7 and puts “sa” queen to safety: never “ta” queen.
    expect(opp?.first).toMatch(/met sa dame à l'abri/);
    expect(opp?.first).toMatch(/pare la menace de mat en f7/);
    expect(opp?.first).not.toMatch(/met ta dame/);
  });

  it("calcul à voix haute : le bilan arrive en fin de ligne, et rien en centipions sur une ligne de mat", () => {
    const short = [ev(270, ["b5d6", "e1e7"]), weak];
    expect(renderHook(() => usePositionCoach({ fen: FEN, lines: short, selected: 0, ply: 1 })).result.current?.tally).toEqual([]);
    expect(renderHook(() => usePositionCoach({ fen: FEN, lines: short, selected: 0, ply: 2 })).result.current?.tally?.[0]).toMatch(/^Fin de la ligne/);
    const mating = [ev(100000, ["b5d6", "e1e7"], 2), weak];
    const info = renderHook(() => usePositionCoach({ fen: FEN, lines: mating, selected: 0, ply: 2 })).result.current;
    expect(info?.tally).toEqual([]);
  });

  it("le dernier coup d'une ligne que le calcul ne couvre pas dit quand même que la ligne s'arrête", () => {
    const single = [ev(270, ["b5d6"]), weak];
    expect(renderHook(() => usePositionCoach({ fen: FEN, lines: single, selected: 0, ply: 1 })).result.current?.tally?.[0]).toMatch(/^Fin de la ligne/);
  });

  it("une reprise dans un échange n'est annoncée comme un gain ni avant ni après", () => {
    const exchange = [ev(0, ["c4e6", "f7e6", "e1e2", "e8e7"])];
    const fen = "4k3/5p2/4b3/8/2B5/8/8/4K3 w - - 0 1";
    const taken = renderHook(() => usePositionCoach({ fen, lines: exchange, selected: 0, ply: 0 })).result.current;
    const retaken = renderHook(() => usePositionCoach({ fen, lines: exchange, selected: 0, ply: 2 })).result.current;
    expect(taken?.reply).toBeTruthy();
    expect(taken?.reply).not.toMatch(/tu perds/);
    expect(retaken?.first).not.toMatch(/gagne/);
  });
});

describe("PositionCoach : couleur de la bulle selon le verdict", () => {
  const base = { index: 0, step: 1, opponentMoves: false, playedText: "Qb1.", gapText: null, first: null, reply: null, moveUci: null, replyUci: null, marks: [], verdictUci: "h2h3" } as const;
  const bubbleClass = (verdict: PositionCoachInfo["verdict"]) => {
    const { container } = render(createElement(PositionCoach, { info: { ...base, verdict }, coachStyle: "merlin", white: true }));
    return container.querySelector(".coach-message")?.className;
  };
  it("gaffe → danger, imprécision → warning, bon coup → success, sans verdict → neutral", () => {
    expect(bubbleClass("blunder")).toContain("danger");
    expect(bubbleClass("inaccuracy")).toContain("warning");
    expect(bubbleClass("good")).toContain("success");
    expect(bubbleClass(null)).toContain("neutral");
  });

  it("porte la classe du coup : la bulle prend la couleur du badge", () => {
    const verdictOf = (verdict: PositionCoachInfo["verdict"]) => render(createElement(PositionCoach, { info: { ...base, verdict }, coachStyle: "merlin", white: true })).container.querySelector(".coach-message")?.getAttribute("data-verdict");
    expect(verdictOf("mistake")).toBe("mistake");
    expect(verdictOf(null)).toBeNull();
  });
});

describe("PositionCoach : écriture du commentaire", () => {
  const base = { index: 0, step: 1, opponentMoves: false, playedText: "Qb1.", gapText: "Meilleur coup : Db1.", first: null, reply: null, moveUci: null, replyUci: null, marks: [], verdict: null, verdictUci: null } as const;
  it("écrit ses lignes l'une après l'autre", () => {
    vi.useFakeTimers();
    const { container } = render(createElement(PositionCoach, { info: base, coachStyle: "merlin", white: true }));
    const rest = (line: string) => container.querySelector(`.${line} .coach-rest`)?.textContent;
    expect(rest("coach-step-body")).toBe("Db1.");
    act(() => { vi.advanceTimersByTime(140); });
    expect(rest("coach-step-body")).toBe("");
    // The 2nd line has started being written but is not finished.
    expect(rest("coach-engine")).not.toBe("");
    act(() => { vi.advanceTimersByTime(1000); });
    expect(rest("coach-engine")).toBe("");
    vi.useRealTimers();
  });

  it("un clic sur la bulle termine le texte, le commentaire suivant s'écrit de nouveau", () => {
    const element = (playedText: string) => createElement(PositionCoach, { info: { ...base, playedText }, coachStyle: "merlin", white: true });
    const { container, rerender } = render(element("Qb1."));
    const unwritten = () => [...container.querySelectorAll(".coach-rest")].map((rest) => rest.textContent).join("");
    expect(unwritten()).toBe("Db1.Meilleur coup : Db1.");
    fireEvent.click(container.querySelector(".coach-bubble")!);
    expect(unwritten()).toBe("");
    rerender(element("Qc2."));
    expect(unwritten()).toContain("Dc2.");
  });
});

describe("PositionCoach : pendant le calcul", () => {
  it("montre Galahad en train d'écrire, et rien sans calcul ni commentaire", () => {
    const shown = (thinking: boolean) => render(createElement(PositionCoach, { info: null, thinking, coachStyle: "merlin", white: true })).container;
    expect(shown(true).querySelector(".coach-message")).not.toBeNull();
    expect(shown(false).querySelector(".coach-message")).toBeNull();
  });
});

describe("PositionCoach : réponse affichée", () => {
  const base = { index: 0, step: 2, playedText: null, gapText: null, first: "Qe7.", reply: "Réponse : Rd8.", moveUci: null, replyUci: null, marks: [], verdict: null, verdictUci: null } as const;
  const text = (opponentMoves: boolean) => render(createElement(PositionCoach, { info: { ...base, opponentMoves }, coachStyle: "merlin", white: true })).container.textContent ?? "";
  it("ne révèle jamais ton prochain coup, mais montre la réponse de l'adversaire", () => {
    expect(text(true)).not.toContain("Ta réponse");
    expect(text(true)).not.toContain("Rd8");
    expect(text(false)).toContain("L’adversaire : Td8.");
  });

  it("rien n'est joué (step 0) : le coup est présenté comme une proposition, pas comme un coup fait", () => {
    const shown = (step: number) => render(createElement(PositionCoach, { info: { ...base, step, opponentMoves: false, first: "e4 : occupe le centre." }, coachStyle: "merlin", white: true })).container.textContent ?? "";
    expect(shown(0)).toContain("Stockfish propose e4 : occupe le centre.");
    expect(shown(1)).not.toContain("Stockfish propose");
  });
});

describe("usePositionCoach : camp du joueur", () => {
  const lines = [best, ev(270, ["b5d6", "e1e7", "d7e8", "f8e8"]), weak];
  it("le camp du bas de l'échiquier est le joueur : les coups de l'autre camp sont à la 3e personne", () => {
    const asBlack = renderHook(() => usePositionCoach({ fen: FEN, lines, selected: 1, ply: 1, playerColor: "b" })).result.current;
    expect(asBlack?.opponentMoves).toBe(true);
    const asWhite = renderHook(() => usePositionCoach({ fen: FEN, lines, selected: 1, ply: 1, playerColor: "w" })).result.current;
    expect(asWhite?.opponentMoves).toBe(false);
  });
});

describe("Galahad : erreur de l'adversaire", () => {
  // Black plays Bd5 (out of protection): the white rook takes the bishop.
  const before = "4k3/8/4b3/8/8/8/8/3RK3 b - - 0 1";
  const after = "4k3/8/8/3b4/8/8/8/3RK3 w - - 0 2";
  const line = { depth: 18, scoreCp: 300, mate: null, pv: ["d1d5", "e8e7", "d5d1"] } as unknown as EngineEval;
  it("dit d'abord ce que l'erreur offre, puis garde la meilleure réponse", () => {
    const info = coachInfoFor({ fen: after, lines: [line], selected: null, played: { fenBefore: before, uci: "e6d5", byOpponent: true, classification: "mistake" }, reference: null, playerColor: "w" });
    expect(info?.playedText).toBe("Tu peux maintenant gagner un fou.");
    expect(info?.first).toBeTruthy();
  });
  it("garde le but du coup quand ce n'est pas une erreur", () => {
    const info = coachInfoFor({ fen: after, lines: [line], selected: null, played: { fenBefore: before, uci: "e6d5", byOpponent: true, classification: "good" }, reference: null, playerColor: "w" });
    expect(info?.playedText).not.toMatch(/gagner/);
  });
});

describe("replyThreatens: threat or likely reply", () => {
  const afterMoves = (...sans: string[]) => { const chess = new Chess(); sans.forEach((san) => chess.move(san)); return chess.fen(); };
  it("is a threat when a piece is newly left to take", () => {
    // After 4.dxe5, ...Nc6 is the second attacker of a pawn defended once.
    expect(replyThreatens(afterMoves("e4", "e5", "Nf3", "d6", "d4", "Bg4", "dxe5"), "b8c6", "e5")).toBe(true);
  });
  it("is not one for a developing move, nor for taking back an exchange", () => {
    expect(replyThreatens(afterMoves("e4"), "b8c6")).toBe(false);
    expect(replyThreatens(afterMoves("e4", "d5", "exd5"), "d8d5", "d5")).toBe(false);
  });
  it("is a threat for a check, or a capture that wins material", () => {
    expect(replyThreatens(afterMoves("e4", "d5"), "f1b5")).toBe(true);
    expect(replyThreatens("4k3/8/4b3/3R4/8/8/8/4K3 b - - 1 1", "e6d5")).toBe(true);
  });
});

describe("withoutMove : la bulle ne redit pas le coup", () => {
  it("retire le coup, garde la phrase et la met en majuscule", () => {
    expect(withoutMove("d5 : menace son pion e4.")).toBe("Menace son pion e4.");
    expect(withoutMove("Nxe5 pour capturer un pion et met son cavalier à l'abri.")).toBe("Capture un pion et met son cavalier à l'abri.");
    expect(withoutMove("Nxc6 pour échanger les cavaliers.")).toBe("Échange les cavaliers.");
    expect(withoutMove("Nxc6 to trade knights.")).toBe("Trades knights.");
    expect(withoutMove("dxe5 pour reprendre le pion.")).toBe("Reprend le pion.");
    expect(withoutMove("Qxb5 pour poursuivre l’échange en b5 : élimination du défenseur.")).toBe("Poursuit l’échange en b5 : élimination du défenseur.");
    expect(withoutMove("dxe5 to win back the pawn.")).toBe("Wins back the pawn.");
    expect(withoutMove("Qxb5 to continue the exchange on b5.")).toBe("Continues the exchange on b5.");
    expect(withoutMove("Nf3: threatens their pawn.")).toBe("Threatens their pawn.");
    expect(withoutMove("Qd7 force le mat en 3.")).toBe("Force le mat en 3.");
    expect(withoutMove("O-O : met son roi à l'abri.")).toBe("Met son roi à l'abri.");
  });

  it("un coup sans rien à dire laisse un titre vide ; un échec seul se dit “Échec.”", () => {
    expect(withoutMove("h3.")).toBe("");
    expect(withoutMove("Qh5+.")).toBe("Échec.");
    expect(withoutMove(null)).toBeNull();
  });

  it("le mat reste reconnu pour que Galahad se taise", () => {
    expect(isMateText(withoutMove("Qh7 : échec et mat.")!)).toBe(true);
  });
});

describe("Galahad : le meilleur coup de l'adversaire ne répète pas la phrase du coup joué", () => {
  // Black bishop attacked by a pawn: it retreats to c8 (played) or to g4 (best), both “à l'abri de ton pion”.
  const before = "4k3/8/4b3/3P4/8/8/8/4K3 b - - 0 1";
  const after = "2b1k3/8/8/3P4/8/8/8/4K3 w - - 0 2";
  const ref = { depth: 18, scoreCp: -50, mate: null, pv: ["e6g4"] } as unknown as EngineEval;
  const line = { depth: 18, scoreCp: 150, mate: null, pv: ["e1e2"] } as unknown as EngineEval;
  it("réduit le meilleur coup à son nom", () => {
    const info = coachInfoFor({ fen: after, lines: [line], selected: null, played: { fenBefore: before, uci: "e6c8", byOpponent: true, classification: "inaccuracy" }, reference: ref, playerColor: "w" });
    expect(info?.playedText).toBe("Met son fou à l'abri de ton pion.");
    expect(info?.gapText).toMatch(/^Meilleur coup : Bg4\.(\n|$)/);
  });
});
