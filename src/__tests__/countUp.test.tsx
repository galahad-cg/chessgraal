import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CountUp from "../components/CountUp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CountUp", () => {
  it("affiche directement la valeur finale quand l'animation n'est pas possible", () => {
    // Removed explicitly: jsdom provides matchMedia since 31.1
    vi.stubGlobal("matchMedia", undefined);
    render(<CountUp value={92.14} suffix=" %" />);
    expect(screen.getByLabelText("92.1 %").textContent).toBe("92.1 %");
  });

  it("affiche directement la valeur finale si l'utilisateur réduit les animations", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<CountUp value={50} decimals={0} />);
    expect(screen.getByLabelText("50").textContent).toBe("50");
  });

  it("part de 0 puis atteint la valeur finale", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    render(<CountUp value={80} decimals={0} />);
    expect(screen.getByLabelText("80").textContent).toBe("0");
    act(() => frames.shift()?.(performance.now() + 5000));
    expect(screen.getByLabelText("80").textContent).toBe("80");
  });
});
