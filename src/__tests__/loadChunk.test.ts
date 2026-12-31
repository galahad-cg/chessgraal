import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chunkOnce, loadChunk } from "../lib/loadChunk";

const url = `${window.location.origin}/assets/View-abc12345.js`;
const missing = () => new TypeError(`Failed to fetch dynamically imported module: ${url}`);

describe("loadChunk", () => {
  const fetchMock = vi.fn(async () => new Response("<html>", { headers: { "content-type": "text/html" } }));
  beforeEach(() => { vi.useFakeTimers(); fetchMock.mockClear(); vi.stubGlobal("fetch", fetchMock); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("tries again by itself, past the page the browser kept instead of the file", async () => {
    const load = vi.fn().mockRejectedValueOnce(missing()).mockResolvedValue("view");
    const result = loadChunk(load);
    await vi.runAllTimersAsync();
    expect(await result).toBe("view");
    expect(fetchMock).toHaveBeenCalledWith(url, { cache: "reload" });
  });

  it("shares one download, and starts afresh after a failure", async () => {
    const load = vi.fn().mockRejectedValue(missing());
    const get = chunkOnce(load);
    const first = get();
    expect(get()).toBe(first);
    const failed = expect(first).rejects.toThrow("Failed to fetch");
    await vi.runAllTimersAsync();
    await failed;
    load.mockResolvedValue("view");
    expect(await get()).toBe("view");
  });
});
