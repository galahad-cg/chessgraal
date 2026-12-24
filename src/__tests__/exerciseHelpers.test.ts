import { acceptableSentence, reasonTail, registerMistake, solutionSentence, tipFits, uciForMove, themeIsNews } from "../components/training/exerciseHelpers";
import { OPPONENT_QUESTION_LINES, nextQuestionLine } from "../components/training/exerciseHelpers";

describe("exerciseHelpers", () => {
  it("uciForMove ajoute la promotion éventuelle", () => {
    expect(uciForMove({ from: "e2", to: "e4" })).toBe("e2e4");
    expect(uciForMove({ from: "a7", to: "a8", promotion: "q" })).toBe("a7a8q");
  });

  it("reasonTail fait une phrase des raisons, avec un sujet si elles commencent par un verbe", () => {
    expect(reasonTail("Dc6 : menace sa dame ; met ta tour à l'abri.")).toBe(" Il menace sa dame et met ta tour à l'abri.");
    expect(reasonTail("Dc6 : ton cavalier ne bouge plus.")).toBe(" Ton cavalier ne bouge plus.");
    expect(reasonTail("Dc6.")).toBe("");
  });

  it("acceptableSentence préfère le but du coup à son écart avec la référence", () => {
    expect(acceptableSentence("d7", "d7 : pousse le pion passé.", 0.5)).toBe("Coup acceptable : d7 pousse le pion passé.");
    expect(acceptableSentence("a3", "a3.", 0.5)).toBe("Coup acceptable : a3 reste à moins de 0.5 pion de la référence.");
    expect(acceptableSentence("Cd5", "Cd5 : échec à la découverte.", 0.5)).toBe("Coup acceptable : Cd5 reste à moins de 0.5 pion de la référence. Échec à la découverte.");
  });

  it("solutionSentence nomme le coup puis ses raisons", () => {
    expect(solutionSentence("Dc6 : menace sa dame ; met ta tour à l'abri.")).toBe("Dc6. Il menace sa dame et met ta tour à l'abri.");
    expect(solutionSentence("Dc6.")).toBe("Dc6.");
  });

  it("registerMistake ne donne un conseil qu'après 3 erreurs du même thème", () => {
    const theme = { id: "test-theme", tips: ["a", "b"] };
    expect(registerMistake(theme)).toBeNull();
    expect(registerMistake(theme)).toBeNull();
    expect(["a", "b"]).toContain(registerMistake(theme));
    expect(registerMistake(theme)).toBeNull();
    expect(registerMistake({ id: "sans-conseil", tips: [] })).toBeNull();
  });

  it("tipFits ne garde que les conseils que l'essai illustre", () => {
    const attempt = { lostMaterial: false, mateAgainst: false, mateAvailable: false, advantageCp: 0 };
    expect(tipFits("safety", attempt)).toBe(false);
    expect(tipFits("safety", { ...attempt, lostMaterial: true })).toBe(true);
    expect(tipFits("safety", { ...attempt, mateAgainst: true })).toBe(true);
    expect(tipFits("missed-mate", attempt)).toBe(false);
    expect(tipFits("missed-mate", { ...attempt, mateAvailable: true })).toBe(true);
    expect(tipFits("conversion", { ...attempt, advantageCp: 149 })).toBe(false);
    expect(tipFits("conversion", { ...attempt, advantageCp: 150 })).toBe(true);
    for (const theme of ["calculation", "opening", "endgame"]) expect(tipFits(theme, attempt)).toBe(true);
  });
});

describe("nextQuestionLine", () => {
  it("propose dix formulations et n'en répète aucune sur six questions de suite", () => {
    expect(new Set(OPPONENT_QUESTION_LINES).size).toBe(10);
    const drawn = Array.from({ length: 60 }, () => nextQuestionLine());
    drawn.forEach((line, index) => expect(drawn.slice(Math.max(0, index - 5), index)).not.toContain(line));
    expect(new Set(drawn).size).toBe(10);
  });

  it("ne laisse jamais entendre qu'une menace existe", () => {
    for (const line of OPPONENT_QUESTION_LINES) expect(line).not.toMatch(/menace|danger|attaque|piège/i);
  });
});

describe("themeIsNews", () => {
  it("n'annonce un thème que quand il change, et tient sa réponse sur tout l'exercice", () => {
    expect(themeIsNews("exercice 1", "blunders")).toBe(true);
    expect(themeIsNews("exercice 1", "blunders")).toBe(true);
    expect(themeIsNews("exercice 2", "blunders")).toBe(false);
    expect(themeIsNews("exercice 2", "blunders")).toBe(false);
    expect(themeIsNews("exercice 3", "opening")).toBe(true);
    expect(themeIsNews("exercice 4", "blunders")).toBe(true);
  });
});

describe("solutionSentence : le verbe garde son sujet", () => {
  it("commence une phrase pour le gain, et ne dit pas “tu gagnes … et met”", () => {
    expect(solutionSentence("Kxd5 pour échanger : passe en finale de pions, avec un pion de plus ; après sa réponse, tu gagnes 5 points de matériel."))
      .toBe("Kxd5 pour échanger. Il passe en finale de pions, avec un pion de plus. Après sa réponse, tu gagnes 5 points de matériel.");
    expect(solutionSentence("De5+ : en 3 coups, tu gagnes 4 points de matériel ; met ton pion d4 à l'abri."))
      .toBe("De5+. En 3 coups, tu gagnes 4 points de matériel. Il met ton pion d4 à l'abri.");
  });
  it("ne prend pas “double échec” pour un verbe", () => {
    expect(solutionSentence("Nf6+ : double échec du cavalier et de la dame.")).toBe("Nf6+. Double échec du cavalier et de la dame.");
  });
});
