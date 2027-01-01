import { describe, it, expect, afterEach } from "vitest";
import { render } from "@testing-library/react";
import SettingsView from "../components/SettingsView";
import { loadReviewSettings } from "../lib/reviewSettings";
import { recordAnalysisSpeed } from "../lib/analysisSpeed";

const noop = () => {};
const openGroups = (highlightPlayer = false) => {
  const { container } = render(<SettingsView depth={16} onDepthChange={noop} busy={false} gameCount={0} resetDisabled={false} onResetAll={noop} settings={loadReviewSettings()} onSettingsChange={noop} onBoardSoundsToggle={noop} boardSoundError="" onClose={noop} highlightPlayer={highlightPlayer} />);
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

  it("give the time of a game at the chosen depth, once measured on this device", () => {
    const depthHint = () => {
      const { container, unmount } = render(<SettingsView depth={17} onDepthChange={noop} busy={false} gameCount={0} resetDisabled={false} onResetAll={noop} settings={loadReviewSettings()} onSettingsChange={noop} onBoardSoundsToggle={noop} boardSoundError="" onClose={noop} />);
      const text = Array.from(container.querySelectorAll("small"), (hint) => hint.textContent ?? "").find((hint) => hint.startsWith("Équilibré"));
      unmount();
      return text;
    };
    expect(depthHint()).toBe("Équilibré · temps pas encore mesuré");
    recordAnalysisSpeed(17, 3000, 40);
    expect(depthHint()).toBe("Équilibré · environ 6 s par partie");
  });

  it("open “Général” from the username link, whatever was remembered", () => {
    localStorage.setItem("chessgraal.settingsSection", "board");
    expect(openGroups(true)).toEqual(["Général"]);
  });
});
