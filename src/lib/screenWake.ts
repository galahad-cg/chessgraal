/*
 * Screen kept on during a long task (analysis of a game): without it, the phone locks after
 * a few dozen seconds and the browser freezes the engine. The lock is released when the page goes to the background;
 * it is requested again on return, as long as the task is running. Without the API (or if refused), nothing changes.
 */
export function keepScreenOn(): () => void {
  const wakeLock = typeof navigator !== "undefined" ? navigator.wakeLock : undefined;
  if (!wakeLock || typeof document === "undefined") return () => {};
  let sentinel: WakeLockSentinel | null = null;
  let done = false;
  const request = () => {
    if (done || document.hidden || (sentinel && !sentinel.released)) return;
    wakeLock.request("screen").then((lock) => {
      if (done) void lock.release().catch(() => {});
      else sentinel = lock;
    }).catch(() => {});
  };
  document.addEventListener("visibilitychange", request);
  request();
  return () => {
    done = true;
    document.removeEventListener("visibilitychange", request);
    void sentinel?.release().catch(() => {});
    sentinel = null;
  };
}
