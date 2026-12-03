import { startTransition, useEffect, useRef, useState } from "react";

/**
 * `value`, but when the position `key` changes less than `quietMs` apart, only the last one gets through
 * (after that quiet delay). On the same position, the value follows immediately (except while waiting).
 * The second term is true during this wait.
 */
export function useCalmValue<T>(value: T, key: string, quietMs: number): [T, boolean] {
  const [calm, setCalm] = useState(value);
  const [waiting, setWaiting] = useState(false);
  const last = useRef({ key, at: -Infinity, rapid: false });
  useEffect(() => {
    const now = performance.now();
    if (key !== last.current.key) last.current = { key, at: now, rapid: now - last.current.at < quietMs };
    if (!last.current.rapid || now - last.current.at >= quietMs) {
      setWaiting(false);
      startTransition(() => setCalm(value));
      return;
    }
    setWaiting(true);
    const timer = window.setTimeout(() => {
      setWaiting(false);
      startTransition(() => setCalm(value));
    }, quietMs - (now - last.current.at));
    return () => window.clearTimeout(timer);
  }, [value, key, quietMs]);
  return [calm, waiting];
}
