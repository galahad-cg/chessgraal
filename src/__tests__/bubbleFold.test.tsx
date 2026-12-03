import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BUBBLE_LINE_BUDGET, MoreLines, foldPoint } from "../components/training/ExerciseFeedback";

describe("budget de lignes d'une bulle", () => {
  it("montre tout ce qui tient dans le budget", () => {
    expect(foldPoint(["a", "b"])).toBe(2);
    expect(foldPoint([])).toBe(0);
  });

  it("replie la suite au-delà du budget, en gardant toujours le premier bloc", () => {
    expect(foldPoint(["a", "b", "c", "d"])).toBe(BUBBLE_LINE_BUDGET);
    expect(foldPoint(["a\nb\nc\nd", "e"])).toBe(1);
  });

  it("« Voir plus » dévoile la suite, qui se referme quand la bulle change", () => {
    const { rerender } = render(<MoreLines id="x"><p>suite</p></MoreLines>);
    expect(screen.queryByText("suite")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voir plus" }));
    expect(screen.getByText("suite")).toBeInTheDocument();
    rerender(<MoreLines id="y"><p>suite</p></MoreLines>);
    expect(screen.queryByText("suite")).toBeNull();
  });
});
