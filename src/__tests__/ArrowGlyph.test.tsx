import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArrowGlyph } from "../components/training/OpponentChoices";

const polyline = (uci: string, orientation: "white" | "black") => {
  const { container } = render(<ArrowGlyph uci={uci} orientation={orientation} color="red" />);
  return container.querySelector("polyline")!.getAttribute("points")!.split(" ").map((point) => point.split(",").map(Number));
};

describe("ArrowGlyph", () => {
  it("garde le sens de la flèche du plateau : e2e4 monte, a1h1 va à droite", () => {
    const up = polyline("e2e4", "white");
    expect(up[0][1]).toBeGreaterThan(up.at(-1)![1]);
    const right = polyline("a1h1", "white");
    expect(right.at(-1)![0]).toBeGreaterThan(right[0][0]);
  });

  it("une longue flèche garde sa direction, pas sa longueur", () => {
    const [short, long] = [polyline("a1a2", "white"), polyline("a1a8", "white")];
    expect(long).toEqual(short);
  });

  it("un cavalier se dessine coudé, grand côté d'abord, et le plateau retourné inverse le sens", () => {
    const white = polyline("g1f3", "white");
    expect(white).toHaveLength(3);
    expect(white[1][0]).toBe(white[0][0]);
    expect(white[1][1]).toBeLessThan(white[0][1]);
    const black = polyline("g1f3", "black");
    expect(black[1][1]).toBeGreaterThan(black[0][1]);
  });
});
