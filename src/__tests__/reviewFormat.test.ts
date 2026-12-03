import { frenchSan } from "../lib/reviewFormat";

describe("frenchSan", () => {
  it("traduit les pièces, la désambiguïsation et la promotion", () => {
    expect(frenchSan("Oui : Nxd5 gagnerait ton pion en d5.")).toBe("Oui : Cxd5 gagnerait ton pion en d5.");
    expect(frenchSan("Bxg4, Qh4xe1+, Rad1, Nbd7, Kf2#")).toBe("Fxg4, Dh4xe1+, Tad1, Cbd7, Rf2#");
    expect(frenchSan("exd8=Q+ puis e8=N")).toBe("exd8=D+ puis e8=C");
  });

  it("laisse le reste du texte intact", () => {
    const text = "Réponse : e5, dxe5, O-O ; Bien joué, Non, Roi en e1, Thème : clouage.";
    expect(frenchSan(text)).toBe(text);
  });
});
