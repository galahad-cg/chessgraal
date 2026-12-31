import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSquareAnnotations } from "../hooks/useSquareAnnotations";

type Marks = { current: ReturnType<typeof useSquareAnnotations> };
/** The right click as the board relays it: the browser event, then the square alone. */
const rightClick = (marks: Marks, square: string, keys: MouseEventInit = {}) => act(() => {
  window.dispatchEvent(new MouseEvent("contextmenu", { button: 2, ...keys }));
  marks.current.toggleSquareAnnotation(square);
});

describe("useSquareAnnotations", () => {
  it("gives each key its own colour", () => {
    const { result } = renderHook(() => useSquareAnnotations());
    rightClick(result, "a1");
    rightClick(result, "b1", { shiftKey: true });
    rightClick(result, "c1", { ctrlKey: true });
    rightClick(result, "d1", { altKey: true });
    expect(new Set(result.current.annotatedSquares.values()).size).toBe(4);
  });

  it("removes a mark of the same colour and replaces one of another colour", () => {
    const { result } = renderHook(() => useSquareAnnotations());
    rightClick(result, "e4");
    const plain = result.current.annotatedSquares.get("e4");
    rightClick(result, "e4", { shiftKey: true });
    expect(result.current.annotatedSquares.get("e4")).not.toBe(plain);
    rightClick(result, "e4", { shiftKey: true });
    expect(result.current.annotatedSquares.size).toBe(0);
  });

  it("keeps Ctrl + click plain on a Mac, where it is the right click", () => {
    const { result } = renderHook(() => useSquareAnnotations());
    rightClick(result, "e4");
    rightClick(result, "e5", { ctrlKey: true, button: 0 });
    expect(result.current.annotatedSquares.get("e5")).toBe(result.current.annotatedSquares.get("e4"));
  });
});
