import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { isHeld, isRepeating, onPress, paceHeldArrows, subscribeHold } from "../lib/press";

function HeldProbe() {
  const held = useSyncExternalStore(subscribeHold, isHeld);
  const repeating = useSyncExternalStore(subscribeHold, isRepeating);
  return <output>{`${held}|${repeating}`}</output>;
}

describe("bouton de navigation gardé enfoncé", () => {
  afterEach(() => vi.useRealTimers());

  it("signale l'appui puis la répétition, et revient au repos au relâchement", () => {
    vi.useFakeTimers();
    const step = vi.fn();
    render(<><button type="button" {...onPress(step, { repeat: step })}>Suivant</button><HeldProbe /></>);
    const state = () => screen.getByRole("status").textContent;
    expect(state()).toBe("false|false");
    fireEvent.pointerDown(screen.getByText("Suivant"), { button: 0, pointerType: "mouse" });
    expect(state()).toBe("true|false");
    expect(step).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(450); });
    expect(state()).toBe("true|true");
    act(() => { window.dispatchEvent(new Event("pointerup")); });
    expect(state()).toBe("false|false");
  });

  it("laisse tomber une répétition du clavier tant que le pas précédent n'est pas affiché", () => {
    vi.useFakeTimers();
    paceHeldArrows();
    const step = vi.fn();
    window.addEventListener("keydown", step);
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    fireEvent.keyDown(document.body, { key: "ArrowLeft", repeat: true });
    expect(step).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(50); });
    fireEvent.keyDown(document.body, { key: "ArrowLeft", repeat: true });
    expect(step).toHaveBeenCalledTimes(2);
    window.removeEventListener("keydown", step);
  });
});
