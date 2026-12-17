import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { BOARD_PIECE_THEME_OPTIONS } from "../lib/boardPieces";

afterEach(() => setActiveLanguage("fr"));

describe("Thèmes de pièces en anglais", () => {
  it("garde le français inchangé", () => {
    expect(BOARD_PIECE_THEME_OPTIONS[0].label).toBe("Table ronde (par défaut)");
  });

  it("traduit les noms de thèmes", () => {
    setActiveLanguage("en");
    expect(BOARD_PIECE_THEME_OPTIONS[0].label).toBe("Round Table (default)");
    expect(BOARD_PIECE_THEME_OPTIONS.map((theme) => theme.label)).toContain("Excalibur");
  });
});
