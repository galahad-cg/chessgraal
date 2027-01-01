// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SettingsView from "../components/SettingsView";
import { loadReviewSettings } from "../lib/reviewSettings";

const noop = () => {};
const open = (resetDisabled = false) => {
  const onResetAll = vi.fn();
  const onClose = vi.fn();
  render(<SettingsView depth={16} onDepthChange={noop} busy={false} gameCount={3} resetDisabled={resetDisabled} onResetAll={onResetAll} settings={loadReviewSettings()} onSettingsChange={noop} onBoardSoundsToggle={noop} boardSoundError="" onClose={onClose} highlightPlayer />);
  return { onResetAll, onClose, button: screen.getByText("Supprimer…").closest("button")! };
};

describe("reset of the data, in the settings", () => {
  afterEach(cleanup);

  it("erases only once confirmed", () => {
    const { onResetAll, button } = open();
    fireEvent.click(button);
    expect(onResetAll).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog").textContent).toContain("les parties importées (3)");
    fireEvent.click(screen.getByText("Tout supprimer"));
    expect(onResetAll).toHaveBeenCalledOnce();
  });

  it("Escape cancels the confirmation and leaves the settings open", () => {
    const { onResetAll, onClose, button } = open();
    fireEvent.click(button);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.querySelector(".settings-overlay.is-closing")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(onResetAll).not.toHaveBeenCalled();
  });

  it("is disabled while an analysis runs", () => {
    expect(open(true).button.disabled).toBe(true);
  });
});
