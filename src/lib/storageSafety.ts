/**
 * Reads and parses a localStorage key. If the JSON is unreadable, the raw value is kept in `<key>-corrupt`
 * (only once, the first copy is kept) before returning `fallback`: the next save does not silently
 * destroy recoverable data.
 */
export function readStoredJson(key: string, fallback: unknown): unknown {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return fallback;
  }
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      if (localStorage.getItem(`${key}-corrupt`) === null) localStorage.setItem(`${key}-corrupt`, raw);
    } catch {
      // Quota or storage unavailable: best effort.
    }
    return fallback;
  }
}
