import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("arrowThreads", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("SharedArrayBuffer", ArrayBuffer);
    vi.stubGlobal("crossOriginIsolated", true);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const cores = (n: number) => vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(n);
  const load = async () => (await import("../lib/engineThreads")).arrowThreads();

  it("half of the cores, between 2 and 4", async () => {
    cores(4);
    expect(await load()).toBe(2);
    cores(8);
    expect(await load()).toBe(4);
    cores(32);
    expect(await load()).toBe(4);
  });

  it("one thread on a small machine, a phone, or a page that is not cross-origin isolated", async () => {
    cores(2);
    expect(await load()).toBe(1);
    cores(12);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(await load()).toBe(1);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("crossOriginIsolated", false);
    expect(await load()).toBe(1);
  });

  it("one thread for good once a threaded engine failed", async () => {
    cores(12);
    const mod = await import("../lib/engineThreads");
    expect(mod.arrowThreads()).toBe(4);
    mod.markThreadsUnavailable();
    expect(mod.arrowThreads()).toBe(1);
  });
});
