import { isTouchDevice } from "./analysisDepth";

/** The multi-thread build needs `SharedArrayBuffer`, hence the cross-origin isolation headers (`public/_headers`, `vite.config.ts`). */
const MIN_CORES = 4;
const MAX_THREADS = 4;

let unavailable = false;

/** A threaded worker that failed to start or crashed: the arrows fall back to the single-thread engine for the rest of the session. */
export function markThreadsUnavailable(): void {
  unavailable = true;
}

/**
 * Threads for the engine that draws the arrows of the position being looked at: half of the cores, 2 to 4 (measured on the lite net,
 * depth 25, 2 lines: 1 thread 16.7 s, 4 threads 10.2 s, 8 threads 11.4 s). 1 = the single-thread engine: phones and the APK (heat, battery,
 * no isolation), small machines, or a page that is not cross-origin isolated.
 */
export function arrowThreads(): number {
  if (unavailable || isTouchDevice()) return 1;
  if (typeof SharedArrayBuffer === "undefined" || typeof self === "undefined" || !self.crossOriginIsolated) return 1;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 1 : 1;
  if (cores < MIN_CORES) return 1;
  return Math.min(MAX_THREADS, Math.max(2, Math.floor(cores / 2)));
}
