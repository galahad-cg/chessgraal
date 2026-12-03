import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const speech = vi.hoisted(() => ({ available: true, speak: vi.fn(), stop: vi.fn() }));
vi.mock("../lib/speech", () => ({ voiceAvailable: () => speech.available, speak: speech.speak, stopSpeaking: speech.stop }));

import LanguageProvider from "../components/LanguageProvider";
import { loadReviewSettings } from "../lib/reviewSettings";

const app = () => <LanguageProvider><p>Application</p></LanguageProvider>;

describe("accueil du premier lancement : langue puis voix de Galahad", () => {
  beforeEach(() => { localStorage.removeItem("chessgraal-language-v1"); localStorage.removeItem("chessgraal-review-settings-v1"); speech.available = true; });
  afterEach(() => { cleanup(); localStorage.setItem("chessgraal-language-v1", "fr"); });

  it("demande la voix après la langue, dans la langue choisie, sans rien enregistrer avant la fin", () => {
    render(app());
    fireEvent.click(screen.getByRole("button", { name: /English/ }));
    expect(screen.getByText("Galahad's voice")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hear a sample" }));
    expect(speech.speak).toHaveBeenCalledWith(expect.stringContaining("Galahad"));
    fireEvent.click(screen.getByRole("button", { name: /Without voice/ }));
    expect(speech.stop).toHaveBeenCalled();
    expect(screen.getByText("Application")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBe("en");
    expect(loadReviewSettings().coachVoice).toBe(false);
  });

  it("« Avec la voix » active la voix", () => {
    render(app());
    fireEvent.click(screen.getByRole("button", { name: /Français/ }));
    fireEvent.click(screen.getByRole("button", { name: /Avec la voix/ }));
    expect(loadReviewSettings().coachVoice).toBe(true);
    expect(screen.getByText("Application")).toBeTruthy();
  });

  it("sans synthèse vocale sur l'appareil, le choix de la langue suffit", () => {
    speech.available = false;
    render(app());
    fireEvent.click(screen.getByRole("button", { name: /Français/ }));
    expect(screen.getByText("Application")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBe("fr");
  });
});
