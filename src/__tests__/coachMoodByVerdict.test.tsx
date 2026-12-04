import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachBubble, moodForVerdict, opponentReaction, silentReaction, toneForVerdict } from "../components/training/ExerciseFeedback";

afterEach(cleanup);

describe("humeur de Galahad selon la classe du coup", () => {
  it.each([
    ["inaccuracy", "doubtful"],
    ["mistake", "angry"],
    ["blunder", "furious"],
    ["best", "happy"],
  ])("%s → %s", (verdict, mood) => {
    const { container } = render(<CoachBubble tone={toneForVerdict(verdict)} verdict={verdict}>Commentaire.</CoachBubble>);
    expect(container.querySelector(".coach-avatar")?.getAttribute("data-mood")).toBe(mood);
  });

  it.each([
    ["inaccuracy", "doubtful", "warning"],
    ["mistake", "angry", "danger"],
    ["blunder", "furious", "danger"],
    ["best", "happy", "success"],
    [null, "neutral", "neutral"],
  ])("règle partagée : %s → humeur %s, ton %s", (verdict, mood, tone) => {
    expect(moodForVerdict(verdict)).toBe(mood);
    expect(toneForVerdict(verdict)).toBe(tone);
  });

  it.each([
    ["inaccuracy", "happy", "success"],
    ["mistake", "happy", "success"],
    ["blunder", "happy", "success"],
    ["best", "neutral", "neutral"],
    ["brilliant", "neutral", "neutral"],
    [null, "neutral", "neutral"],
  ])("coup de l'adversaire : %s → humeur %s, ton %s (jamais de colère contre sa faute)", (verdict, mood, tone) => {
    expect(opponentReaction(verdict)).toEqual({ mood, tone });
  });

  it.each([
    ["blunder", "happy", "success"],
    ["mistake", "neutral", "neutral"],
    ["inaccuracy", "neutral", "neutral"],
    ["best", "neutral", "neutral"],
    ["brilliant", "neutral", "neutral"],
    [null, "neutral", "neutral"],
  ])("réglage « commenter l'adversaire » décoché, coup %s : seule une gaffe le fait réagir (humeur %s, ton %s)", (verdict, mood, tone) => {
    expect(silentReaction(verdict)).toEqual({ mood, tone });
  });

  it("sans commentaire, l'avatar et la bulle restent, avec des points à la place du texte", () => {
    const { container } = render(<CoachBubble silent mood="happy" tone="success">Texte.</CoachBubble>);
    expect(container.querySelector(".coach-message.silent .coach-avatar")?.getAttribute("data-mood")).toBe("happy");
    expect(container.querySelector(".coach-message.silent .coach-bubble .coach-typing")).not.toBeNull();
    expect(container.textContent).not.toContain("Texte.");
  });

  it("garde l'humeur imposée (l'exercice la choisit lui-même)", () => {
    const { container } = render(<CoachBubble tone="danger" verdict="blunder" mood="hint">Indice.</CoachBubble>);
    expect(container.querySelector(".coach-avatar")?.getAttribute("data-mood")).toBe("hint");
  });

  it("s'endort après 5 clics rapides sur l'avatar (sans basculer la variante au 5e), se réveille au clic suivant", () => {
    const onToggle = vi.fn();
    const { container } = render(<CoachBubble avatarAction={{ state: "play", label: "Jouer", onToggle }}>Commentaire.</CoachBubble>);
    const avatar = () => container.querySelector(".coach-avatar") as HTMLElement;
    for (let i = 0; i < 4; i++) fireEvent.click(avatar());
    expect(avatar().getAttribute("data-mood")).not.toBe("sleeping");
    fireEvent.click(avatar());
    expect(avatar().getAttribute("data-mood")).toBe("sleeping");
    expect(onToggle).toHaveBeenCalledTimes(4);
    fireEvent.pointerDown(window);
    expect(avatar().getAttribute("data-mood")).not.toBe("sleeping");
  });

  it("ne s'endort pas si les clics sont espacés", () => {
    vi.useFakeTimers();
    const { container } = render(<CoachBubble>Commentaire.</CoachBubble>);
    const avatar = container.querySelector(".coach-avatar") as HTMLElement;
    for (let i = 0; i < 5; i++) { fireEvent.click(avatar); vi.advanceTimersByTime(800); }
    expect(avatar.getAttribute("data-mood")).not.toBe("sleeping");
    vi.useRealTimers();
  });
});
