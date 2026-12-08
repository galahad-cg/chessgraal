import { useEffect, useRef } from "react";

// Layers opened over a screen: the back button closes the top one before leaving the screen.
const layers: (() => void)[] = [];

/** Used by the APK's back button; returns `true` if a layer was closed. */
export function closeTopLayer(): boolean {
  const close = layers[layers.length - 1];
  close?.();
  return close !== undefined;
}

type Watcher = { onclose: (() => void) | null; destroy: () => void };
let watcher: Watcher | null = null;

// The installed web app has no back event: Chrome on Android sends it to a CloseWatcher.
// Android only (elsewhere it would also take Escape, already handled), and a single one: Chrome may close several together.
function syncWatcher() {
  const CloseWatcher = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher;
  if (!layers.length) {
    watcher?.destroy();
    watcher = null;
  } else if (!watcher && CloseWatcher && /Android/i.test(navigator.userAgent)) {
    watcher = new CloseWatcher();
    // Re-armed after the render: the closed layer may stay open on a previous step (exercise twin → exercise).
    watcher.onclose = () => { watcher = null; closeTopLayer(); setTimeout(syncWatcher); };
  }
}

export function useBackToClose(onClose: () => void, open = true) {
  const handler = useRef(onClose);
  handler.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const close = () => handler.current();
    layers.push(close);
    syncWatcher();
    return () => {
      layers.splice(layers.indexOf(close), 1);
      syncWatcher();
    };
  }, [open]);
}
