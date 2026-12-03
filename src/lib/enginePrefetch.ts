import { Capacitor } from "@capacitor/core";

/**
 * Downloads the Stockfish files (script + 1.8 MB WebAssembly) in the background so that the service worker has them in its cache
 * before the first analysis: without it, the first « Analyze » click waits for the download. Nothing to do in the Android app,
 * where the files are already on the phone.
 */
export function prefetchEngine(): void {
  if (Capacitor.isNativePlatform()) return;
  for (const file of ["stockfish.js", "stockfish.wasm"]) {
    fetch(`${import.meta.env.BASE_URL}engine/${file}`).catch(() => undefined);
  }
}
