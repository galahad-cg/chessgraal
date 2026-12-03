import { describe, it, expect } from "vitest";
import { announcesLine } from "../hooks/useLineAutoplay";
import type { PositionCoachInfo } from "../components/PositionCoach";

const info = (over: Partial<PositionCoachInfo>): PositionCoachInfo => ({
  index: 0, step: 0, opponentMoves: false, playedByOpponent: false, mateIn: null, playedText: null, gapText: null,
  first: null, reply: null, moveUci: null, replyUci: null, marks: [], verdict: null, verdictUci: null, ...over,
});

describe("announcesLine", () => {
  it("est vrai quand Galahad annonce un gain ou une perte de matériel, ou un mat", () => {
    expect(announcesLine(info({ first: "Dxf3 : au bout de 2 coups, tu gagnes 2 points de matériel." }))).toBe(true);
    expect(announcesLine(info({ playedText: "Tu peux maintenant gagner un fou." }))).toBe(true);
    expect(announcesLine(info({ first: "Qxf7 force le mat en 2." }))).toBe(true);
    expect(announcesLine(info({ playedText: "a6.", gapText: "Meilleur coup : Cxe4 pour capturer un pion, sacrifice qui attire le cavalier adverse en e4, où d5 le frappe ensuite." }))).toBe(true);
    expect(announcesLine(info({ first: "Cd5 : fourchette du cavalier, qui attaque la dame et la tour." }))).toBe(true);
    expect(announcesLine(info({ playedText: "Ton coup est une erreur.", gapText: "Meilleur coup : Cxe5, en 3 coups, tu gagnes 3 points de matériel" }))).toBe(true);
  });

  it("est vrai dès que le coup est mauvais (erreur, gaffe), même sans annonce", () => {
    expect(announcesLine(info({ playedText: "Ce coup est une erreur.", verdict: "mistake" }))).toBe(true);
    expect(announcesLine(info({ playedText: "Gaffe.", verdict: "blunder" }))).toBe(true);
    expect(announcesLine(info({ playedText: "Imprécision.", verdict: "inaccuracy" }))).toBe(false);
  });

  it("est faux pour un coup d'ouverture, un bon coup ou l'absence de commentaire", () => {
    expect(announcesLine(null)).toBe(false);
    expect(announcesLine(info({ first: "e4 : il prend le centre et libère le fou et la dame." }))).toBe(false);
    expect(announcesLine(info({ playedText: "Coup de théorie : la Défense Philidor.", verdict: "book" }))).toBe(false);
    expect(announcesLine(info({ first: "Cf3 : il développe le cavalier.", tally: ["Fin de la ligne : matériel inchangé."] }))).toBe(false);
  });
});
