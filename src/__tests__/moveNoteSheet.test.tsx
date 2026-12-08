import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MoveNoteSheet from "../components/review/MoveNoteSheet";
import { closeTopLayer } from "../hooks/useBackToClose";

afterEach(cleanup);

describe("phone note sheet", () => {
  const open = () => {
    const onClick = vi.fn();
    const view = render(<MoveNoteSheet label="Note" onClose={() => {}}><button type="button" onClick={onClick}>Cancel</button></MoveNoteSheet>);
    return { onClick, button: view.getByRole("button") };
  };

  it("ignores the click left by the finger that opened it", () => {
    const { onClick, button } = open();
    fireEvent.click(button, { detail: 1 });
    expect(onClick).not.toHaveBeenCalled();
  });

  it("accepts a press made inside it", () => {
    const { onClick, button } = open();
    fireEvent.pointerDown(button);
    fireEvent.click(button, { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is closed by the back button before the screen is left", () => {
    const onClose = vi.fn();
    const view = render(<MoveNoteSheet label="Note" onClose={onClose}>note</MoveNoteSheet>);
    expect(closeTopLayer()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(closeTopLayer()).toBe(false);
  });

  it("accepts a keyboard activation", () => {
    const { onClick, button } = open();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
