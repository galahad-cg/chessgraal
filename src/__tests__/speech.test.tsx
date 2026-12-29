import { act, cleanup, fireEvent, render } from "@testing-library/react";
import PositionCoach, { isMateText, type PositionCoachInfo } from "../components/PositionCoach";
import { CoachBubble, TypedText, setTextTyping } from "../components/training/ExerciseFeedback";
import { SettingsContext } from "../hooks/useSettings";
import { loadReviewSettings } from "../lib/reviewSettings";
import { setActiveLanguage } from "../i18n";
import { choosePhoneVoice, chosenPhoneVoice, speak, speakAfter, speakableText, spokenLines, stopSpeaking, voiceLevel, voiceNamesMove, voiceReached, voiceSpeaking } from "../lib/speech";
import { spokenClauses, spokenSpelling } from "../lib/spokenSpelling";

type Utterance = { text: string; lang: string; rate: number; voice?: { name: string }; onend: () => void; onboundary?: (event: { charIndex: number }) => void };
const spoken: Utterance[] = [];
const cancel = vi.fn();
const flush = () => act(async () => {});
/** End of sentence `at` (the last one by default): the voice moves on to the next one. */
const endUtterance = (at = spoken.length - 1) => act(async () => spoken[at].onend());
/** Makes the voice say everything it has to say, sentence after sentence. */
const finishSpeech = async () => {
  await flush();
  for (let at = 0; at < spoken.length; at += 1) {
    spoken[at].onend();
    await flush();
  }
};
const allSpoken = () => spoken.map((utterance) => utterance.text).join(" ");
const frenchVoices = [{ name: "Microsoft Hortense", voiceURI: "hortense", lang: "fr-FR" }, { name: "Microsoft Paul", voiceURI: "paul", lang: "fr-FR" }];

beforeEach(() => {
  localStorage.clear();
  spoken.length = 0;
  cancel.mockClear();
  vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; lang = ""; rate = 1; voice: unknown; onend: () => void = () => {}; constructor(text: string) { this.text = text; } });
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => frenchVoices,
    speak: (utterance: Utterance) => { spoken.push(utterance); },
    cancel,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});

afterEach(() => {
  stopSpeaking();
  vi.unstubAllGlobals();
});

describe("speakableText", () => {
  it("prononce les coups en toutes lettres", () => {
    expect(speakableText("Il sort son roi de la colonne e, où ta tour le vise.")).toBe("Il sort son roi de la colonne| e,| où ta tour le vise.");
    expect(speakableText("Qxf3 est le meilleur coup.")).toBe("dame prend| f| 3| est le meilleur coup.");
    expect(speakableText("Il répond Nf6+.")).toBe("Il répond,| cavalier| f| 6| échec.|");
    expect(speakableText("Rook : Rad1, puis Bxf7#")).toBe("Rook : tour| a| d| 1,| puis fou prend| f| 7| échec et mat|");
    expect(speakableText("dxe5 et e8=Q+")).toBe("d| prend| e| 5| et| e| 8| promotion dame échec|");
    expect(speakableText("fxe5 et Rff1")).toBe("f| prend| e| 5| et tour| f| f| 1|");
    expect(speakableText("Il répond Rae8+.")).toBe("Il répond,| tour| a| e| 8| échec.|");
    expect(speakableText("Il répond Raxe8.")).toBe("Il répond,| tour| a| prend| e| 8.|");
    expect(speakableText("O-O ou O-O-O ?")).toBe("petit roque ou grand roque ?");
  });

  it("sépare les signes de chaque case, sans toucher aux mots", () => {
    expect(speakableText("Ton fou en f3 reste fort.")).toBe("Ton fou en| f| 3| reste fort.");
    expect(speakableText("Non : il menace Qxg3, qui gagne ton pion.")).toBe("Non : il menace dame prend| g| 3,| qui gagne ton pion.");
    expect(speakableText("gxf3 puis Rag1")).toBe("g| prend| f| 3| puis tour| a| g| 1|");
    expect(speakableText("Tu vois e4 ?")).toBe("Tu vois| e| 4 ?");
    expect(speakableText("e4, puis d4.\nBien.")).toBe("e| 4,| puis| d| 4.| Bien.");
  });

  it("laisse les mots tranquilles", () => {
    expect(speakableText("Ton pion en e4 reste à l'abri de sa tour.")).toBe("Ton pion en| e| 4| reste à l'abri de sa tour.");
  });

  it("transforme la mise en page en pauses", () => {
    expect(speakableText("Trouvé.\nCe coup menace.\nIndice 1/3 · Pièce")).toBe("Trouvé. Ce coup menace. Indice 1 sur 3, Pièce");
    expect(speakableText("Coup 5. · trait aux Blancs.")).toBe("Coup 5, trait aux Blancs.");
    expect(speakableText("Attaqué 1 fois pour 0 défenseur, 21 fois, 1 case, 1 coup.")).toBe("Attaqué une fois pour 0 défenseur, 21 fois, une case, 1 coup.");
  });

  it("assemble les lignes présentes", () => {
    expect(spokenLines("Juste.", null, "Da4+.")).toBe("Juste.\nDa4+.");
  });
  it("un coup qui mate n'est pas dit (le son du mat doit s'entendre)", () => {
    expect(isMateText("Cd5 : échec et mat.")).toBe(true);
    expect(isMateText("Nd5: checkmate.")).toBe(true);
    expect(isMateText("Cd5 : menace un échec et mat.")).toBe(false);
    expect(isMateText("Re7 : pare l’échec.")).toBe(false);
  });
});

describe("spokenSpelling", () => {
  it("fait entendre le r de “perd”", () => {
    expect(spokenSpelling("ta position y perd.")).toContain("y père");
    expect(spokenSpelling("tu perds")).toContain("tu père");
    expect(spokenSpelling("Développe le fou, puis son développement")).toBe("Dévlope le fou, pui son dévlopeman");
    expect(spokenSpelling("tu es en retard de 1 point")).toContain("en retare de");
    expect(spokenSpelling("3 coups plus tard, au bord, au hasard, le plus fort, la plupart des écarts")).toBe("3 cou plus tare, au bore, au hasare, le plus fore, la plupare des écare");
    expect(spokenSpelling("un pion offert")).toContain("offer");
  });

  it("fait la liaison de “est un appât” et laisse “toi” tel quel", () => {
    expect(spokenSpelling("Ton pion est un appât : s’il le prenait")).toContain("è t'un apâ :");
    expect(spokenSpelling("Quel appât.")).toBe("Quel apâ.");
    expect(spokenSpelling("À toi de jouer.")).toBe("À toi de joué.");
  });

  it("appuie le R de “tour”, à peine audible sinon", () => {
    expect(spokenSpelling("Il joue tour| a| e| 8.")).toBe("Il joue toure| a| e| 8.");
    expect(spokenSpelling("Tour a1.")).toBe("Toure a1.");
  });

  it("écrit les finales muettes comme elles s'entendent", () => {
    expect(spokenSpelling("Coup 31, trait aux Blancs. Avant de jouer : que veut l'adversaire ?")).toBe("Cou 31, trè aux Blan. Avan de joué : que veu l'adversaire ???");
  });

  it("insiste sur le point d'interrogation pour que la voix monte", () => {
    expect(spokenClauses(spokenSpelling("Tu vois ta dame ? Elle reste en prise.")).map((clause) => clause.trim())).toEqual(["Tu voi ta dame ???", "Elle reste en prise."]);
  });

  it("distingue les verbes au pluriel des mots en -ent", () => {
    expect(spokenSpelling("Ils attaquent souvent, vraiment.")).toBe("Ils attaque souvan, vraiman.");
  });

  it("garde les consonnes qui s'entendent", () => {
    expect(spokenSpelling("Galahad voit un mat, un échec et un coup offert en plus.")).toBe("Galahad voi un matte, un échèque et un cou offer en plus.");
    expect(spokenSpelling("Reste ouvert à travers cet hiver.")).toBe("Reste ouver à traver cet hiver.");
  });
});

describe("spokenClauses", () => {
  const clauses = (text: string) => spokenClauses(text).map((clause) => clause.trim());

  it("marque un arrêt après l'annonce d'un coup, sans toucher aux autres phrases", () => {
    expect(clauses(spokenSpelling(speakableText("Il joue Rae8 et vise ta dame.")))).toEqual(["Il joue,|", "toure|", "a|", "e|", "8|", "et vise ta dame."]);
    expect(speakableText("Il joue dans le vide.")).toBe("Il joue dans le vide.");
  });

  it("isole chaque élément d'un coup ambigu", () => {
    expect(clauses("Ensuite, il joue tour| a| e| 8 et vise ta dame. Ensuite rien.")).toEqual(["Ensuite,", "il joue tour|", "a|", "e|", "8 et vise ta dame.", "Ensuite rien."]);
  });

  it("coupe aux deux-points, même après un mot court", () => {
    expect(clauses("Thème : gaffes et pièces laissées en prise.")).toEqual(["Thème :", "gaffes et pièces laissées en prise."]);
    expect(clauses("Toi : dame prend effe 3. Il répond,| toure| a| e| 8.")).toEqual(["Toi :", "dame prend effe 3.", "Il répond,|", "toure|", "a|", "e|", "8."]);
    expect(clauses("Avant de jouer : que veut l'adversaire ?")).toEqual(["Avant de jouer :", "que veut l'adversaire ?"]);
  });

  it("coupe aux fins de phrase et aux virgules", () => {
    expect(clauses("Coup 31, trait aux Blancs. Avant de jouer, que veut l'adversaire ?")).toEqual(["Coup 31, trait aux Blancs.", "Avant de jouer,", "que veut l'adversaire ?"]);
    expect(clauses("Bien vu, tu as senti la fourchette.")).toEqual(["Bien vu, tu as senti la fourchette."]);
  });

  it("ne perd jamais la fin du texte, même courte", () => {
    expect(clauses("Bien vu.")).toEqual(["Bien vu."]);
    expect(clauses("Ta dame reste en prise. Bien vu.")).toEqual(["Ta dame reste en prise.", "Bien vu."]);
  });

  it("garde une phrase d'un mot avec la suite, et les décimales entières", () => {
    expect(clauses("Trouvé. Ce coup menace sa dame.")).toEqual(["Trouvé. Ce coup menace sa dame."]);
    expect(clauses("Il reste −1,31 pour toi.")).toEqual(["Il reste −1,31 pour toi."]);
  });
});

describe("speak", () => {
  it("sait quels mots de la bulle la voix a atteints, phrase après phrase", async () => {
    speak("Ton pion en d5 est un appât. Ensuite Nf4 ouvre la colonne e.");
    await flush();
    expect(voiceReached("Ton pion")).toBe(true);
    expect(voiceReached("Nf4")).toBe(false);
    expect(voiceSpeaking()).toBe(true);
    await endUtterance();
    expect(voiceReached("Nf4")).toBe(true);
    await endUtterance();
    expect(voiceSpeaking()).toBe(false);
    speak("Autre bulle.");
    stopSpeaking();
    expect(voiceReached("Autre")).toBe(false);
  });

  it("lit une ligne tardive à la suite de la bulle, sans la couper", async () => {
    speak("Bulle en cours.");
    await flush();
    speakAfter("Meilleur coup : Fe3.");
    await flush();
    expect(spoken).toHaveLength(1);
    await endUtterance();
    expect(spoken).toHaveLength(2);
    expect(spoken[1].text).toContain("fou e 3");
  });

  it("lit une ligne tardive arrivée après la fin de la bulle", async () => {
    speak("Bulle courte.");
    await finishSpeech();
    expect(voiceSpeaking()).toBe(false);
    speakAfter("Dernière ligne inédite.");
    await flush();
    expect(spoken.at(-1)?.text).toContain("Dernière");
  });

  it("oublie la ligne tardive quand la bulle change", async () => {
    speak("Bulle en cours.");
    await flush();
    speakAfter("Meilleur coup : Fe3.");
    stopSpeaking();
    speak("Autre bulle.");
    await finishSpeech();
    expect(allSpoken()).not.toContain("Meilleur");
    expect(spoken.at(-1)?.text).toContain("Autre");
  });

  it("annonce le démarrage de la voix une seule fois", async () => {
    const started = vi.fn();
    speak("Première phrase. Deuxième phrase.", started);
    await finishSpeech();
    expect(started).toHaveBeenCalledTimes(1);
  });

  it("voiceLevel suit la bouche de Galahad, et retombe à zéro quand la voix se tait", async () => {
    expect(voiceLevel()).toBe(0);
    speak("Bulle au volume variable.");
    await flush();
    expect(voiceLevel()).toBeGreaterThanOrEqual(0.4);
    act(() => spoken[0].onboundary?.({ charIndex: 0 }));
    expect(voiceLevel()).toBeGreaterThanOrEqual(0);
    expect(voiceLevel()).toBeLessThanOrEqual(1);
    stopSpeaking();
    expect(voiceLevel()).toBe(0);
  });

  it("voiceNamesMove suit les phrases qui nomment un coup", async () => {
    speak("Il joue e4 et menace. Bien vu.");
    await flush();
    expect(voiceNamesMove()).toBe(true);
    await endUtterance();
    expect(voiceNamesMove()).toBe(false);
    stopSpeaking();
    expect(voiceNamesMove()).toBe(false);
  });

  it("se tait sans synthèse vocale, sans erreur", async () => {
    vi.stubGlobal("speechSynthesis", undefined);
    speak("Le cavalier prend.");
    await flush();
    await flush();
    expect(voiceSpeaking()).toBe(false);
  });
});

describe("voix de l'appareil", () => {
  it("lit avec speechSynthesis, en préférant une voix masculine, et s'arrête avec stopSpeaking", async () => {
    speak("Le cavalier prend.");
    await flush();
    expect(allSpoken()).toContain("cavalier");
    expect(spoken[0].voice?.name).toBe("Microsoft Paul");
    stopSpeaking();
    expect(cancel).toHaveBeenCalled();
  });

  it("préfère “Google français” à une voix masculine", async () => {
    frenchVoices.push({ name: "Google français", voiceURI: "Google français", lang: "fr-FR" });
    try {
      expect(await chosenPhoneVoice()).toBe("Google français");
      speak("Le cavalier prend.");
      await flush();
      expect(spoken[0].voice?.name).toBe("Google français");
    } finally {
      frenchVoices.pop();
    }
  });

  it("respecte la voix choisie dans les Réglages", async () => {
    localStorage.setItem("chessgraal-native-voice-v1", "hortense");
    speak("Le cavalier prend.");
    await flush();
    expect(spoken[0].voice?.name).toBe("Microsoft Hortense");
  });
});

describe("PositionCoach : voix", () => {
  const info = (gapPending: boolean, playedText: string): PositionCoachInfo => ({
    index: 0, step: 0, opponentMoves: false, playedByOpponent: false, mateIn: null, playedText,
    gapText: gapPending ? null : "Meilleur coup : Db6.\nTu perds cinq points.", gapPending,
    first: "Tb1 menace ta dame.", reply: null, moveUci: null, replyUci: null, marks: [], verdict: "blunder", verdictUci: null,
  });
  const coach = (gapPending: boolean, playedText = "Ff6.") => (
    <SettingsContext.Provider value={{ ...loadReviewSettings(), coachVoice: true }}><PositionCoach info={info(gapPending, playedText)} white /></SettingsContext.Provider>
  );

  it("lit la riposte avant le meilleur coup, comme la bulle", async () => {
    render(coach(false));
    await finishSpeech();
    expect(allSpoken()).toMatch(/répon[\s\S]*Meilleur/);
  });

  it("attend le meilleur coup pour lire la riposte", async () => {
    const view = render(coach(true, "Tc8."));
    await finishSpeech();
    expect(allSpoken()).not.toMatch(/répon/);
    view.rerender(coach(false, "Tc8."));
    await finishSpeech();
    expect(allSpoken()).toMatch(/répon[\s\S]*Meilleur/);
  });

  it("lit aussi un bon coup sans mat en jeu", async () => {
    render(<SettingsContext.Provider value={{ ...loadReviewSettings(), coachVoice: true }}><PositionCoach info={{ ...info(false, "Cf3."), verdict: "good" }} white /></SettingsContext.Provider>);
    await finishSpeech();
    expect(allSpoken()).toMatch(/Meilleur/);
  });
});

describe("CoachBubble : voix", () => {
  const bubble = (coachVoice: boolean, props: Partial<Parameters<typeof CoachBubble>[0]> = {}) => (
    <SettingsContext.Provider value={{ ...loadReviewSettings(), coachVoice }}><CoachBubble speech="Bien vu." {...props} /></SettingsContext.Provider>
  );

  it("parle par défaut, y compris sur écran tactile, et se tait si le réglage est coupé", () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    try {
      localStorage.removeItem("chessgraal-review-settings-v1");
      expect(loadReviewSettings().coachVoice).toBe(true);
    } finally {
      window.matchMedia = matchMedia;
    }
    render(bubble(false));
    expect(spoken).toHaveLength(0);
  });

  it("lit la bulle une fois, et se tait quand elle disparaît", async () => {
    const view = render(bubble(true));
    view.rerender(bubble(true));
    await flush();
    expect(spoken.map((utterance) => utterance.text)).toEqual(["Bien vu."]);
    cancel.mockClear();
    view.unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it("laisse les réactions ouvrir la bouche seulement quand la voix est coupée", () => {
    const { container, rerender } = render(bubble(false));
    const avatar = () => container.querySelector(".coach-avatar")!;
    expect(avatar().hasAttribute("data-voiceless")).toBe(true);
    rerender(bubble(true));
    expect(avatar().hasAttribute("data-voiceless")).toBe(false);
  });

  it("ne balance pas la tête avec la voix pendant une réaction, puis reprend", async () => {
    vi.useFakeTimers();
    try {
      const { container } = render(bubble(true, { speech: "Cavalier f6, puis tour e1 : le roi est exposé et la dame arrive." }));
      const avatar = container.querySelector<HTMLElement>(".coach-avatar")!;
      const run = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
      const lift = () => Math.abs(parseFloat(avatar.style.getPropertyValue("--talk-lift")));
      const fire = (type: string) => { const event = new Event(type, { bubbles: true }); Object.assign(event, { animationName: "coach-recoil" }); avatar.querySelector(".coach-knight")!.dispatchEvent(event); };
      await flush();
      await run(600);
      expect(avatar.hasAttribute("data-talking")).toBe(true);
      expect(lift()).toBeGreaterThan(0);
      fire("animationstart");
      await run(500);
      expect(avatar.hasAttribute("data-talking")).toBe(true);
      expect(lift()).toBe(0);
      expect(Math.abs(parseFloat(avatar.style.getPropertyValue("--talk-tilt")))).toBe(0);
      fire("animationend");
      await run(600);
      expect(lift()).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("écriture calée sur la voix", () => {
    const text = <TypedText text="Bien vu." />;
    const unwritten = (container: HTMLElement) => container.querySelector(".coach-rest")?.textContent;
    const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });

    beforeEach(() => { vi.useFakeTimers(); setTextTyping(true); });
    afterEach(() => { vi.useRealTimers(); setTextTyping(false); });

    it("attend que la voix démarre pour écrire", async () => {
      const { container } = render(bubble(true, { children: text }));
      expect(unwritten(container)).toBe("Bien vu.");
      await flush();
      await wait(100);
      expect(unwritten(container)).not.toBe("Bien vu.");
    });

    it("écrit sans la voix si elle tarde trop", async () => {
      vi.stubGlobal("speechSynthesis", { ...speechSynthesis, getVoices: () => [], addEventListener: () => {}, removeEventListener: () => {} });
      const { container } = render(bubble(true, { children: text }));
      await flush();
      await wait(1000);
      expect(unwritten(container)).toBe("Bien vu.");
      await wait(3000);
      await wait(100);
      expect(unwritten(container)).not.toBe("Bien vu.");
    });

    it("n'attend pas une voix désactivée", async () => {
      const silent = render(bubble(false, { children: text }));
      await wait(100);
      expect(unwritten(silent.container)).not.toBe("Bien vu.");
    });

    it("n'efface pas un texte commencé quand la voix repart", async () => {
      const view = render(bubble(true, { children: text }));
      await flush();
      await wait(100);
      const left = unwritten(view.container);
      view.rerender(bubble(true, { children: text, speech: "Bien vu. Autre ligne." }));
      await flush();
      expect(unwritten(view.container)).toBe(left);
    });

    it("écrit tout d'un coup au clic, même avant le premier son", async () => {
      const { container } = render(bubble(true, { children: text }));
      fireEvent.click(container.querySelector(".coach-bubble") as HTMLElement);
      await flush();
      expect(unwritten(container)).toBe("");
    });
  });

  it("attend la fin de l'analyse et ne parle pas sans Galahad ni endormi", async () => {
    const view = render(bubble(true, { typing: true }));
    await flush();
    expect(spoken).toHaveLength(0);
    view.rerender(bubble(true));
    await flush();
    expect(spoken).toHaveLength(1);
    view.unmount();
    render(bubble(true, { asleep: true }));
    await flush();
    expect(spoken).toHaveLength(1);
  });

  it("ne relit pas en se réveillant la bulle déjà dite, mais lit celle qu'il n'a jamais dite", async () => {
    const view = render(bubble(true));
    await flush();
    expect(spoken).toHaveLength(1);
    view.rerender(bubble(true, { asleep: true }));
    await flush();
    view.rerender(bubble(true));
    await flush();
    expect(spoken).toHaveLength(1);
    view.unmount();
    const drowsy = render(bubble(true, { asleep: true }));
    await flush();
    drowsy.rerender(bubble(true));
    await flush();
    expect(spoken).toHaveLength(2);
  });
});

describe("Galahad se tait en arrière-plan", () => {
  it("s'arrête quand la page est masquée (écran verrouillé, appli quittée)", async () => {
    speak("Le cavalier prend.");
    await flush();
    expect(voiceSpeaking()).toBe(true);
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(voiceSpeaking()).toBe(false);
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });
});

describe("voix en anglais", () => {
  const englishVoices = [
    { name: "Microsoft Hortense", voiceURI: "hortense", lang: "fr-FR" },
    { name: "Alex", voiceURI: "alex", lang: "en-US" },
    { name: "Google UK English Female", voiceURI: "Google UK English Female", lang: "en-GB" },
    { name: "Google UK English Male", voiceURI: "Google UK English Male", lang: "en-GB" },
  ];
  beforeEach(() => setActiveLanguage("en"));
  afterEach(() => setActiveLanguage("fr"));

  it("dit les coups en anglais", () => {
    expect(speakableText("Qxf3 is the best move.")).toBe("queen takes| f| 3| is the best move.");
    expect(speakableText("They reply Nf6+.")).toBe("They reply,| knight| f| 6| check.|");
    expect(speakableText("Rook: Rad1, then Bxf7#")).toBe("Rook: rook| a| d| 1,| then bishop takes| f| 7| checkmate|");
    expect(speakableText("dxe5 and e8=Q+")).toBe("d| takes| e| 5| and| e| 8| promotes to queen check|");
    expect(speakableText("O-O or O-O-O?")).toBe("castles kingside or castles queenside?");
  });

  it("dit les colonnes, les fractions et laisse 1 tel quel", () => {
    expect(speakableText("Your rook takes the open e-file.")).toBe("Your rook takes the open e| file.");
    expect(speakableText("Hint 1/3 · Piece")).toBe("Hint 1 of 3, Piece");
    expect(speakableText("Attacked 1 time, 1 square.")).toBe("Attacked 1 time, 1 square.");
  });

  it("ne réécrit pas les mots anglais comme pour une voix française", () => {
    expect(spokenSpelling("It is a mate with plus the temps.")).toBe("It is a mate with plus the temps.");
  });

  it("parle en en-GB avec une voix anglaise, masculine d'office", async () => {
    vi.stubGlobal("speechSynthesis", { getVoices: () => englishVoices, speak: (utterance: Utterance) => { spoken.push(utterance); }, cancel, addEventListener: () => {}, removeEventListener: () => {} });
    expect(await chosenPhoneVoice()).toBe("Google UK English Male");
    speak("They reply Nf6.");
    await flush();
    expect(spoken[0].lang).toBe("en-GB");
    expect(spoken[0].voice?.name).toBe("Google UK English Male");
  });

  it("retient une voix par langue", async () => {
    vi.stubGlobal("speechSynthesis", { getVoices: () => [...englishVoices, { name: "Google français", voiceURI: "Google français", lang: "fr-FR" }], speak: () => {}, cancel, addEventListener: () => {}, removeEventListener: () => {} });
    choosePhoneVoice("Google UK English Female");
    expect(await chosenPhoneVoice()).toBe("Google UK English Female");
    setActiveLanguage("fr");
    expect(await chosenPhoneVoice()).toBe("Google français");
    expect(localStorage.getItem("chessgraal-native-voice-v1")).toBeNull();
  });
});
