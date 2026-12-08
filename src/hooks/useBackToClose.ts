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

export function useBackToClose(onClose: () => void) {
  const handler = useRef(onClose);
  handler.current = onClose;
  useEffect(() => {
    const close = () => handler.current();
    layers.push(close);
    // The installed web app has no back event: Chrome routes Android's back to a CloseWatcher.
    const CloseWatcher = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher;
    const watcher = CloseWatcher ? new CloseWatcher() : null;
    if (watcher) watcher.onclose = close;
    return () => {
      watcher?.destroy();
      layers.splice(layers.indexOf(close), 1);
    };
  }, []);
}
