import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ReviewMoveList from "../components/review/ReviewMoveList";
import { displayClassification } from "../lib/reviewFormat";
import type { ReviewMove } from "../lib/types";

const SANS = ["e4", "e5", "Nf3", "Nc6", "Bb5"];
const moves = SANS.map((san, i) => ({ ply: i + 1, moveNumber: Math.floor(i / 2) + 1, color: i % 2 ? "b" : "w", san, classification: i === 3 ? "mistake" : "good" }) as ReviewMove);
const shownClass = (move: ReviewMove) => displayClassification(move);

function list(index: number, onSelect: (ply: number) => void, variationTrail: { label: string; sans: string[] } | null = null, onLeave?: () => void) {
  return <ReviewMoveList moves={moves} index={index} masked={false} variationTrail={variationTrail} tab="coup" shownClass={shownClass} onSelect={onSelect} onLeave={onLeave} />;
}
const selected = (container: HTMLElement) => [...container.querySelectorAll(".live-move-cell.selected")].map((cell) => cell.textContent);

describe("ReviewMoveList", () => {
  it("déplace la sélection et la variante avec le coup affiché, d'une ligne à l'autre", () => {
    const { container, rerender } = render(list(1, () => undefined));
    expect(selected(container)).toHaveLength(1);
    expect(selected(container)[0]).toContain("e4");
    rerender(list(4, () => undefined, { label: "Variante", sans: ["a6"] }));
    expect(selected(container)).toHaveLength(1);
    expect(selected(container)[0]).toContain("Cc6");
    expect(container.querySelectorAll(".live-move-variation")).toHaveLength(1);
    expect(container.querySelector(".in-variation")?.textContent).toContain("Cc6");
    rerender(list(5, () => undefined));
    expect(selected(container)[0]).toContain("Fb5");
    expect(container.querySelectorAll(".live-move-variation")).toHaveLength(0);
  });

  it("appelle le dernier onSelect reçu, même sur une ligne qui ne s'est pas re-rendue", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(list(1, first));
    rerender(list(1, latest));
    fireEvent.click(screen.getByText("Cf3"));
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith(3);
  });

  it("propose de quitter la variante par un clic droit sur sa ligne", () => {
    const onLeave = vi.fn();
    const { container } = render(list(4, () => undefined, { label: "Variante 1", sans: ["a6"] }, onLeave));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(container.querySelector(".live-move-variation")!, { clientX: 40, clientY: 60 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Quitter la variante/ }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("n'ouvre aucun menu sans variante à quitter", () => {
    const { container } = render(list(4, () => undefined, { label: "Variante 1", sans: ["a6"] }));
    fireEvent.contextMenu(container.querySelector(".live-move-variation")!);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
