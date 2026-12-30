import { beforeEach, describe, expect, it } from "vitest";
import { isLightAppTheme, loadReviewSettings } from "../lib/reviewSettings";

const KEY = "chessgraal-review-settings-v1";

describe("réglages enregistrés avant les noms chevaleresques", () => {
  beforeEach(() => localStorage.clear());

  it("anciennes clés converties vers les nouvelles", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "classic", appTheme: "vert" }));
    const settings = loadReviewSettings();
    expect(settings.pieceTheme).toBe("table-ronde");
    expect(settings.appTheme).toBe("broceliande");
  });

  it("métallique et Galahad deviennent Excalibur, Tournoi devient Sienne", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "metallic", appTheme: "tournoi" }));
    expect(loadReviewSettings()).toMatchObject({ pieceTheme: "excalibur", appTheme: "sienne" });
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "galahad" }));
    expect(loadReviewSettings().pieceTheme).toBe("excalibur");
  });

  it("les nouvelles clés sont conservées et une valeur inconnue retombe sur le défaut", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "table-ronde", appTheme: "tokyo" }));
    expect(loadReviewSettings()).toMatchObject({ pieceTheme: "table-ronde", appTheme: "tokyo" });
  });

  it("le thème clair est conservé tel quel", () => {
    localStorage.setItem(KEY, JSON.stringify({ appTheme: "clair" }));
    expect(loadReviewSettings().appTheme).toBe("clair");
  });

  it("menace adverse : flèche affichée par défaut, même avec les autres flèches décochées", () => {
    localStorage.setItem(KEY, JSON.stringify({ showArrows: false }));
    expect(loadReviewSettings()).toMatchObject({ showArrows: false, showThreats: true });
    localStorage.setItem(KEY, JSON.stringify({ showThreats: false }));
    expect(loadReviewSettings().showThreats).toBe(false);
  });

  it("flèches : décochées par défaut, le choix enregistré prime", () => {
    expect(loadReviewSettings().showArrows).toBe(false);
    localStorage.setItem(KEY, JSON.stringify({ appTheme: "clair" }));
    expect(loadReviewSettings().showArrows).toBe(false);
    localStorage.setItem(KEY, JSON.stringify({ showArrows: true }));
    expect(loadReviewSettings().showArrows).toBe(true);
  });

  it("lignes Stockfish : 1 par défaut, sur écran tactile aussi, le choix enregistré prime", () => {
    expect(loadReviewSettings().bestLines).toBe(1);
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    try {
      expect(loadReviewSettings().bestLines).toBe(1);
      localStorage.setItem(KEY, JSON.stringify({ appTheme: "clair" }));
      expect(loadReviewSettings().bestLines).toBe(1);
      localStorage.setItem(KEY, JSON.stringify({ bestLines: 3 }));
      expect(loadReviewSettings().bestLines).toBe(3);
    } finally {
      window.matchMedia = original;
    }
  });

  it("notifications : rappel d'entraînement à midi par défaut (l’ancien 19:00 aussi) ; heure invalide ignorée", () => {
    expect(loadReviewSettings()).toMatchObject({ trainingReminder: true, trainingReminderTime: "12:00" });
    localStorage.setItem(KEY, JSON.stringify({ trainingReminder: true, trainingReminderTime: "07:30" }));
    expect(loadReviewSettings()).toMatchObject({ trainingReminder: true, trainingReminderTime: "07:30" });
    localStorage.setItem(KEY, JSON.stringify({ trainingReminderTime: "25h" }));
    expect(loadReviewSettings().trainingReminderTime).toBe("12:00");
    localStorage.setItem(KEY, JSON.stringify({ trainingReminderTime: "19:00" }));
    expect(loadReviewSettings().trainingReminderTime).toBe("12:00");
  });

  it("Brocéliande clair est reconnu et compté parmi les thèmes clairs", () => {
    localStorage.setItem(KEY, JSON.stringify({ appTheme: "broceliande-clair" }));
    expect(loadReviewSettings().appTheme).toBe("broceliande-clair");
    expect(isLightAppTheme("broceliande-clair")).toBe(true);
    expect(isLightAppTheme("broceliande")).toBe(false);
  });
});
