import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

/** Values kept for the lifetime of the page only (never written to storage): a closed tab or a reload starts again from the default. */
const memory = new Map<string, unknown>();

/**
 * `useState` whose value survives the component being unmounted (switching tab or screen), so a list the user unfolded stays unfolded.
 * Without a key (`null`) it behaves as a plain `useState`.
 */
export function useSessionState<T>(key: string | null, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const read = () => (key !== null && memory.has(key) ? (memory.get(key) as T) : initial);
  const [value, setValue] = useState<T>(read);
  const [currentKey, setCurrentKey] = useState(key);
  // The same component can be reused for another key (another opening): take that key's own value.
  if (currentKey !== key) { setCurrentKey(key); setValue(read()); }
  useEffect(() => { if (key !== null) memory.set(key, value); }, [key, value]);
  return [value, setValue];
}
