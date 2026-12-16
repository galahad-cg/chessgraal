import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

type FetchEvent = { request: { url: string; method: string; mode: string; headers: Headers }; respondWith: (response: Promise<Response>) => void };

const reply = (type: string, body: string) => new Response(body, { headers: { "content-type": type } });

/** Runs public/sw.js against an empty cache and asks it for one file, the network giving `replies` in turn. */
async function ask(path: string, replies: Response[]) {
  const listeners: Record<string, (event: FetchEvent) => void> = {};
  const scope = { location: { origin: "https://app.test" }, addEventListener: (name: string, listener: (event: FetchEvent) => void) => { listeners[name] = listener; } };
  const put = vi.fn();
  const caches = { open: async () => ({ match: async () => undefined, put }) };
  const fetch = vi.fn(async (_request: unknown, _init?: RequestInit) => replies.shift() as Response);
  new Function("self", "caches", "fetch", readFileSync("public/sw.js", "utf8"))(scope, caches, fetch);
  let answered: Promise<Response> | undefined;
  listeners.fetch({ request: { url: `https://app.test${path}`, method: "GET", mode: "cors", headers: new Headers() }, respondWith: (response) => { answered = response; } });
  return { response: await answered!, fetch, put };
}

describe("service worker: a file answered with the page", () => {
  it("asks again past the browser cache, and keeps the real file", async () => {
    const { response, fetch, put } = await ask("/assets/app-abc.js", [reply("text/html", "<html>"), reply("application/javascript", "real")]);
    expect(await response.text()).toBe("real");
    expect(fetch.mock.calls[1][1]).toEqual({ cache: "reload" });
    expect(put).toHaveBeenCalledOnce();
  });

  it("answers with an error nobody keeps while the file is still missing", async () => {
    const { response, put } = await ask("/assets/app-abc.js", [reply("text/html", "<html>"), reply("text/html", "<html>")]);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(put).not.toHaveBeenCalled();
  });
});
