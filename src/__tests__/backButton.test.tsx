import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConfirmDialog from "../components/ConfirmDialog";
import PopupMenu from "../components/PopupMenu";
import { useReviewNavigation } from "../components/review/useReviewNavigation";
import SettingsView from "../components/SettingsView";
import { loadReviewSettings } from "../lib/reviewSettings";
import { closeTopLayer, useBackToClose } from "../hooks/useBackToClose";

afterEach(cleanup);

describe("back button", () => {
  it("closes an open menu, and does nothing once it is closed", () => {
    render(<PopupMenu className="m" triggerClassName="t" icon={null} label="Menu">{() => <span>row</span>}</PopupMenu>);
    expect(closeTopLayer()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    act(() => { expect(closeTopLayer()).toBe(true); });
    expect(screen.queryByText("row")).toBeNull();
    expect(closeTopLayer()).toBe(false);
  });

  it("keeps the installed web app's watcher armed while a layer stays open", () => {
    vi.useFakeTimers();
    const watchers: { onclose: (() => void) | null }[] = [];
    vi.stubGlobal("CloseWatcher", class { onclose: (() => void) | null = null; constructor() { watchers.push(this); } destroy() {} });
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    const stepBack = vi.fn();
    const Layer = () => { useBackToClose(stepBack); return null; };
    const view = render(<Layer />);
    watchers[0].onclose?.();
    vi.runAllTimers();
    watchers[1].onclose?.();
    expect(stepBack).toHaveBeenCalledTimes(2);
    view.unmount();
    vi.runAllTimers();
    expect(watchers).toHaveLength(2);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("goes from the licences back to the settings before closing them", () => {
    const onClosing = vi.fn();
    const noop = () => {};
    render(<SettingsView depth={16} onDepthChange={noop} busy={false} gameCount={0} resetDisabled={false} onResetAll={noop} settings={loadReviewSettings()} onSettingsChange={noop} onBoardSoundsToggle={noop} boardSoundError="" onClose={noop} onClosing={onClosing} />);
    fireEvent.click(screen.getByRole("button", { name: /Licences/ }));
    act(() => { closeTopLayer(); });
    expect(screen.getByRole("button", { name: /Licences/ })).toBeTruthy();
    expect(onClosing).not.toHaveBeenCalled();
    act(() => { closeTopLayer(); });
    expect(onClosing).toHaveBeenCalled();
  });

  it("leaves a variation of the Review before leaving the page", () => {
    const exitLine = vi.fn();
    const reset = vi.fn();
    const props = { candidates: { exitLine, selected: null }, exploration: { reset, moves: [] }, branchOrigin: { current: null }, shownLine: null, inVariation: false } as unknown as Parameters<typeof useReviewNavigation>[0];
    const view = renderHook(useReviewNavigation, { initialProps: props });
    expect(closeTopLayer()).toBe(false);
    view.rerender({ ...props, inVariation: true });
    expect(closeTopLayer()).toBe(true);
    expect(reset).toHaveBeenCalledTimes(1);
    view.rerender({ ...props, inVariation: true, shownLine: { pv: [] } as unknown as typeof props.shownLine });
    closeTopLayer();
    expect(exitLine).toHaveBeenCalledTimes(1);
  });

  it("takes a try back with ‹, its first move included, but not on a held press", () => {
    const undo = vi.fn();
    const props = { candidates: { exitLine: vi.fn(), selected: null, ply: 0 }, exploration: { reset: vi.fn(), undo, moves: [{}] }, explorationPly: null, branchOrigin: { current: null }, gameLines: { fen: "" }, shownLine: null, inVariation: true } as unknown as Parameters<typeof useReviewNavigation>[0];
    const view = renderHook(useReviewNavigation, { initialProps: props });
    expect(view.result.current.backBlocked).toBe(false);
    view.result.current.swipeTo.current(-1, true);
    expect(undo).not.toHaveBeenCalled();
    view.result.current.swipeTo.current(-1);
    expect(undo).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it("closes the window on top first", () => {
    const below = vi.fn();
    const above = vi.fn();
    const dialog = (onCancel: () => void) => <ConfirmDialog title="t" confirmLabel="ok" onConfirm={() => {}} onCancel={onCancel}>x</ConfirmDialog>;
    const view = render(<>{dialog(below)}</>);
    view.rerender(<>{dialog(below)}{dialog(above)}</>);
    closeTopLayer();
    expect(above).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });
});
