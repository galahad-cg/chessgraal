import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LanguageProvider from "../components/LanguageProvider";
import { detectBrowserLanguage } from "../i18n";
import { loadReviewSettings } from "../lib/reviewSettings";

const app = () => <LanguageProvider><p>Application</p></LanguageProvider>;
const browserLanguages = (languages: string[]) => vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);

describe("first launch: a single language screen, Galahad's voice off", () => {
  beforeEach(() => { localStorage.removeItem("chessgraal-language-v1"); localStorage.removeItem("chessgraal-review-settings-v1"); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.setItem("chessgraal-language-v1", "fr"); });

  it("applies the browser's language without asking, with the voice off", () => {
    browserLanguages(["fr-CA", "en"]);
    render(app());
    expect(screen.getByText("Application")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBe("fr");
    expect(loadReviewSettings().coachVoice).toBe(false);
  });

  it("asks for the language when the browser's is not supported, and ends with the voice off", () => {
    browserLanguages(["de-DE"]);
    render(app());
    fireEvent.click(screen.getByRole("button", { name: /English/ }));
    expect(screen.getByText("Application")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBe("en");
    expect(loadReviewSettings().coachVoice).toBe(false);
  });

  it("nothing is saved before the choice", () => {
    browserLanguages(["de-DE"]);
    render(app());
    expect(screen.queryByText("Application")).toBeNull();
    expect(localStorage.getItem("chessgraal-language-v1")).toBeNull();
  });

  it("gives the tab the title of the applied language", () => {
    browserLanguages(["fr-FR"]);
    render(app());
    expect(document.title).toBe("Chessgraal · Analyse et entraînement aux échecs");
    cleanup();
    localStorage.setItem("chessgraal-language-v1", "en");
    render(app());
    expect(document.title).toBe("Chessgraal · Chess analysis and training");
  });

  it("leaves /fr/ for the root, on the same screen, only in English", () => {
    browserLanguages(["fr-FR"]);
    window.history.replaceState(null, "", "/fr/#/stats");
    render(app());
    expect(location.pathname).toBe("/fr/");
    cleanup();
    localStorage.setItem("chessgraal-language-v1", "en");
    render(app());
    expect(location.pathname + location.hash).toBe("/#/stats");
    // Going back to an entry written while the app was in French.
    window.history.replaceState(null, "", "/fr/#/games");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(location.pathname + location.hash).toBe("/#/games");
    window.history.replaceState(null, "", "/");
  });

  it("detects the first supported language, ignoring region and unsupported ones", () => {
    browserLanguages(["de-DE", "FR-be", "en-US"]);
    expect(detectBrowserLanguage()).toBe("fr");
    browserLanguages(["de-DE"]);
    expect(detectBrowserLanguage()).toBeNull();
  });
});
