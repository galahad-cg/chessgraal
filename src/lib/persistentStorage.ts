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
