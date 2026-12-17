import { describe, it, expect, afterEach } from "vitest";
import { render } from "@testing-library/react";
import SettingsView from "../components/SettingsView";
import { loadReviewSettings } from "../lib/reviewSettings";

const noop = () => {};
const openGroups = (highlightPlayer = false) => {
  const { container } = render(<SettingsView depth={16} onDepthChange={noop} busy={false} settings={loadReviewSettings()} onSettingsChange={noop} onBoardSoundsToggle={noop} boardSoundError="" onClose={noop} highlightPlayer={highlightPlayer} />);
  return Array.from(container.querySelectorAll("details[open] > summary"), (summary) => summary.textContent?.trim());
};

describe("Settings groups", () => {
  afterEach(() => localStorage.clear());

  it("are all closed until one is opened", () => {
    expect(openGroups()).toEqual([]);
  });

  it("reopen on the remembered one", () => {
    localStorage.setItem("chessgraal.settingsSection", "general");
    expect(openGroups()).toEqual(["Général"]);
  });

  it("open “Général” from the username link, whatever was remembered", () => {
    localStorage.setItem("chessgraal.settingsSection", "board");
    expect(openGroups(true)).toEqual(["Général"]);
  });
});
