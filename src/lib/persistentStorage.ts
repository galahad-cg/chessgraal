/**
 * Asks the browser not to purge Chessgraal's data (localStorage, IndexedDB) when the device runs low on space.
 * Chrome and Safari decide on their own (often yes for an installed app); Firefox may ask the question.
 * Returns `true` if storage is (or becomes) persistent, `false` if it is not, `null` if the browser cannot say.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
  if (!storage?.persist || !storage.persisted) return null;
  try {
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return null;
  }
}

/** Firefox is the one browser that puts a question to the user (the others decide silently). */
export const isFirefox = (): boolean => typeof navigator !== "undefined" && /Firefox\//.test(navigator.userAgent);

/** Whether the browser already keeps the data (`null`: it cannot say). */
export async function isStoragePersistent(): Promise<boolean | null> {
  try {
    return typeof navigator === "undefined" || !navigator.storage?.persisted ? null : await navigator.storage.persisted();
  } catch {
    return null;
  }
}

/** Set once the question has been put, so that a refusal is not asked again on every visit. Specific to the device. */
export const PERSIST_ASKED_KEY = "chessgraal-persist-asked-v1";

/**
 * Asks for persistent storage a single time, when the user has data worth keeping (not at the first launch, where
 * Firefox's question would come out of nowhere). `beforePrompt` runs only if the browser is about to be asked, so the
 * app can explain why. Returns the answer, or `null` if the question was already put or cannot be.
 */
export async function askPersistentStorageOnce(beforePrompt?: () => void): Promise<boolean | null> {
  try {
    if (localStorage.getItem(PERSIST_ASKED_KEY)) return null;
    localStorage.setItem(PERSIST_ASKED_KEY, "1");
    const storage = navigator.storage;
    if (storage?.persisted && !(await storage.persisted())) beforePrompt?.();
  } catch { return null; }
  return requestPersistentStorage();
}
