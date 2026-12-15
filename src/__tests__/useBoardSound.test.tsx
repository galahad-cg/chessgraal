import { renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeContext extends EventTarget {
  static instances: FakeContext[] = [];
  state: AudioContextState = "suspended";
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  resume = vi.fn(async () => { this.state = "running"; this.dispatchEvent(new Event("statechange")); });
  close = vi.fn(async () => { this.state = "closed"; });
  constructor() { super(); FakeContext.instances.push(this); }
  createBuffer(_c: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { return { buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() }; }
  createBiquadFilter() { return { type: "", frequency: { value: 0 }, connect: vi.fn() }; }
  createGain() { return { gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }; }
  createOscillator() { return { frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }; }
}

describe("useBoardSound: one shared audio context", () => {
  beforeEach(() => {
    FakeContext.instances = [];
    vi.resetModules();
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeContext;
  });
  afterEach(() => { delete (window as unknown as { AudioContext?: unknown }).AudioContext; });

  it("two screens share a single context", async () => {
    const { useBoardSound } = await import("../hooks/useBoardSound");
    const a = renderHook(() => useBoardSound(true, 0.5));
    const b = renderHook(() => useBoardSound(true, 0.5));
    await act(async () => { a.result.current.playBoardSound("move"); b.result.current.playBoardSound("capture"); await Promise.resolve(); });
    expect(FakeContext.instances).toHaveLength(1);
  });

  it("the first user gesture creates and resumes the context before any sound is requested", async () => {
    const { useBoardSound } = await import("../hooks/useBoardSound");
    renderHook(() => useBoardSound(true, 0.5));
    await act(async () => { document.dispatchEvent(new Event("pointerdown")); await Promise.resolve(); });
    expect(FakeContext.instances).toHaveLength(1);
    expect(FakeContext.instances[0].state).toBe("running");
  });

  it("a later gesture wakes a context the browser suspended", async () => {
    const { useBoardSound } = await import("../hooks/useBoardSound");
    renderHook(() => useBoardSound(true, 0.5));
    await act(async () => { document.dispatchEvent(new Event("keydown")); await Promise.resolve(); });
    const context = FakeContext.instances[0];
    context.state = "suspended";
    await act(async () => { document.dispatchEvent(new Event("pointerdown")); await Promise.resolve(); });
    expect(context.state).toBe("running");
  });

  it("does nothing while sounds are turned off", async () => {
    const { useBoardSound } = await import("../hooks/useBoardSound");
    const hook = renderHook(() => useBoardSound(false, 0.5));
    await act(async () => { hook.result.current.playBoardSound("move"); document.dispatchEvent(new Event("pointerdown")); await Promise.resolve(); });
    expect(FakeContext.instances).toHaveLength(0);
  });
});
