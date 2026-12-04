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

  it("choosing the language ends the welcome, with the voice off", () => {
    render(app());
    fireEvent.click(screen.getByRole("button", { name: /English/ }));
    expect(screen.getByText("Application")).toBeTruthy();
    expect(localStorage.getItem("chessgraal-language-v1")).toBe("en");
    expect(loadReviewSettings().coachVoice).toBe(false);
  });

  it("nothing is saved before the choice", () => {
    render(app());
    expect(screen.queryByText("Application")).toBeNull();
    expect(localStorage.getItem("chessgraal-language-v1")).toBeNull();
  });

  it("lists the browser's language first", () => {
    browserLanguages(["fr-CA", "en"]);
    render(app());
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names[0]).toMatch(/Français/);
    expect(names[1]).toMatch(/English/);
  });

  it("detects the first supported language, ignoring region and unsupported ones", () => {
    browserLanguages(["de-DE", "FR-be", "en-US"]);
    expect(detectBrowserLanguage()).toBe("fr");
    browserLanguages(["de-DE"]);
    expect(detectBrowserLanguage()).toBeNull();
  });
});
