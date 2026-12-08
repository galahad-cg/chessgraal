import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConfirmDialog from "../components/ConfirmDialog";
import PopupMenu from "../components/PopupMenu";
import { closeTopLayer } from "../hooks/useBackToClose";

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
