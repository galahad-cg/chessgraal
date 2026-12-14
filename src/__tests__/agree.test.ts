import { describe, expect, it } from "vitest";
import { agree, translate } from "../i18n";

describe("agree", () => {
  it("agrees each (s) with the number written before it", () => {
    expect(translate("fr", "thx.count", { count: 1 })).toBe("1 exercice");
    expect(translate("fr", "thx.count", { count: 3 })).toBe("3 exercices");
    expect(agree("1/5 position(s) parcourue(s)", "fr")).toBe("1/5 positions parcourues");
    expect(agree("2 partie(s) pour 1 faute(s)", "fr")).toBe("2 parties pour 1 faute");
    expect(agree("1 win(s), 2 loss(es)", "en")).toBe("1 win, 2 losses");
  });

  it("treats zero and decimals as each language does", () => {
    expect(agree("0 acquise(s)", "fr")).toBe("0 acquise");
    expect(agree("0 game(s)", "en")).toBe("0 games");
    expect(agree("1.5 erreur(s)", "fr")).toBe("1.5 erreur");
    expect(agree("1.5 error(s)", "en")).toBe("1.5 errors");
  });
});
