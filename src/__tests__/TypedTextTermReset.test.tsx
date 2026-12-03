import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TermOpenContext, TypedText, forgetReadTexts } from "../components/training/ExerciseFeedback";

const TERM = "Attaque à la découverte";

function bubble(text: string, onOpen: (term: string, line: string | null) => boolean | void) {
  return (
    <TermOpenContext.Provider value={onOpen}>
      <TypedText text={text} />
    </TermOpenContext.Provider>
  );
}

describe("TypedText : terme ouvert", () => {
  afterEach(() => { vi.useRealTimers(); forgetReadTexts(); });

  it("ne rouvre pas l'illustration du terme quand le texte change (autre coup)", async () => {
    vi.useFakeTimers();
    const onOpen = vi.fn(() => true);
    const { rerender } = render(bubble("Meilleur coup : c5, attaque à la découverte possible.", onOpen));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    fireEvent.click(screen.getByRole("button", { name: /découverte/i }));
    expect(onOpen).toHaveBeenLastCalledWith(TERM, expect.stringContaining("c5"));

    onOpen.mockClear();
    rerender(bubble("h4 : Mais le coup c5, attaque à la découverte possible.", onOpen));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(onOpen.mock.calls.some(([, line]) => line !== null)).toBe(false);
    expect(screen.getByRole("button", { name: /découverte/i }).getAttribute("aria-expanded")).toBe("false");
  });

  it("met en pastille le terme du commentaire, pas le motif nommé en fin de bulle", async () => {
    vi.useFakeTimers();
    render(bubble("Le fou fait une enfilade : il attaque deux pièces. Motif : Fourchette · Clouage.", vi.fn()));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    const terms = screen.getAllByRole("button").map((button) => [button.textContent, button.classList.contains("gloss-chip")]);
    expect(terms).toEqual([["enfilade", true], ["Fourchette", false], ["Clouage", false]]);
  });
});
