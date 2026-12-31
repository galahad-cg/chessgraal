/** Waits before each new try (ms): a deployment spreads in a few seconds. About 15 s in all, then the failure is reported. */
const RETRY_DELAYS = [500, 1500, 4000, 9000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the host sends for a file it does not have (yet): the page itself, with a 200 status. */
const isMissing = (response: Response) => !response.ok || (response.headers.get("content-type") ?? "").includes("text/html");

/**
 * /assets/ is served as immutable: a page received in place of a file stays in the browser's cache, and every later import fails on it.
 * Each file already asked for is read from that cache, and fetched again past it when it is not the file.
 */
async function refreshMissingAssets(error: unknown): Promise<void> {
  const asked = performance.getEntriesByType("resource").map((entry) => entry.name);
  const named = /https?:\/\/\S+\.js/.exec(error instanceof Error ? error.message : "")?.[0];
  const assets = new Set([...asked, ...(named ? [named] : [])].filter((url) => url.startsWith(`${window.location.origin}/assets/`) && /\.(js|css)$/.test(url)));
  await Promise.all([...assets].map(async (url) => {
    const kept = await fetch(url, { cache: "force-cache" }).catch(() => null);
    if (!kept || isMissing(kept)) await fetch(url, { cache: "reload" }).catch(() => undefined);
  }));
  // Vite asks for a stylesheet once only: the link that failed is put back, otherwise the view would come up without its styles.
  await Promise.all([...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="/assets/"]')].filter((link) => !link.sheet).map((link) => {
    const again = link.cloneNode() as HTMLLinkElement;
    const settled = new Promise((resolve) => { again.onload = resolve; again.onerror = resolve; });
    link.replaceWith(again);
    return settled;
  }));
}

/** Downloads a file loaded on demand, and tries again by itself when it is missing (a deployment still spreading, a network cut). */
export async function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS) {
    try {
      return await load();
    } catch (error) {
      await wait(delay);
      await refreshMissingAssets(error);
    }
  }
  return load();
}

/** The same download shared by every caller, and kept; a failure is forgotten, so that the next call starts afresh. */
export function chunkOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | null = null;
  return () => {
    kept ??= loadChunk(load).catch((error) => { kept = null; throw error; });
    return kept;
  };
}
