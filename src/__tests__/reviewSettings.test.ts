import { beforeEach, describe, expect, it } from "vitest";
import { isLightAppTheme, loadReviewSettings, saveReviewSettings } from "../lib/reviewSettings";

const KEY = "chessgraal-review-settings-v1";

describe("réglages enregistrés avant les noms chevaleresques", () => {
  beforeEach(() => localStorage.clear());

  it("anciennes clés converties vers les nouvelles", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "classic", coachStyle: "eye", appTheme: "vert" }));
    const settings = loadReviewSettings();
    expect(settings.pieceTheme).toBe("table-ronde");
    expect(settings.coachStyle).toBe("merlin");
    expect(settings.appTheme).toBe("broceliande");
  });

  it("métallique, Galahad et Tournoi deviennent les valeurs par défaut", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "metallic", appTheme: "tournoi" }));
    expect(loadReviewSettings()).toMatchObject({ pieceTheme: "excalibur", appTheme: "sienne" });
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "galahad" }));
    expect(loadReviewSettings().pieceTheme).toBe("excalibur");
  });

  it("les nouvelles clés sont conservées et une valeur inconnue retombe sur le défaut", () => {
    localStorage.setItem(KEY, JSON.stringify({ pieceTheme: "table-ronde", appTheme: "tokyo", coachStyle: "nimportequoi" }));
    expect(loadReviewSettings()).toMatchObject({ pieceTheme: "table-ronde", appTheme: "tokyo", coachStyle: "cyber" });
  });

  it("le thème clair est conservé tel quel", () => {
    localStorage.setItem(KEY, JSON.stringify({ appTheme: "clair" }));
    expect(loadReviewSettings().appTheme).toBe("clair");
  });

  it("lignes Stockfish : 3 par défaut, 2 sur écran tactile, le choix enregistré prime", () => {
    expect(loadReviewSettings().bestLines).toBe(3);
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    try {
      expect(loadReviewSettings().bestLines).toBe(2);
      localStorage.setItem(KEY, JSON.stringify({ appTheme: "clair" }));
      expect(loadReviewSettings().bestLines).toBe(2);
      localStorage.setItem(KEY, JSON.stringify({ bestLines: 3 }));
      expect(loadReviewSettings().bestLines).toBe(3);
    } finally {
      window.matchMedia = original;
    }
  });

  it("notifications : sauvegarde active, rappel d'entraînement à midi par défaut (l’ancien 19:00 aussi) ; heure invalide ignorée", () => {
    expect(loadReviewSettings()).toMatchObject({ backupReminder: true, trainingReminder: true, trainingReminderTime: "12:00" });
    localStorage.setItem(KEY, JSON.stringify({ backupReminder: false, trainingReminder: true, trainingReminderTime: "07:30" }));
    expect(loadReviewSettings()).toMatchObject({ backupReminder: false, trainingReminder: true, trainingReminderTime: "07:30" });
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

  it("last move: on by default, even over a “false” saved before; a later choice is kept", () => {
    localStorage.setItem(KEY, JSON.stringify({ lastMoveHighlight: false }));
    expect(loadReviewSettings().lastMoveHighlight).toBe(true);
    saveReviewSettings({ ...loadReviewSettings(), lastMoveHighlight: false });
    expect(loadReviewSettings().lastMoveHighlight).toBe(false);
  });
});
