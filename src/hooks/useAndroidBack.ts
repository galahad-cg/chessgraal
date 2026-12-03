import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";

/**
 * Android's back button: `onBack` goes up one screen in the application and returns `true` if it acted.
 * Otherwise we follow the history (tabs, Review) and, at the very top, we quit the application.
 * No effect in the browser, where the browser's back already follows the address.
 */
export function useAndroidBack(onBack: () => boolean) {
  const handler = useRef(onBack);
  handler.current = onBack;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    let remove: (() => void) | null = null;
    void import("@capacitor/app").then(async ({ App }) => {
      const listener = await App.addListener("backButton", ({ canGoBack }) => {
        if (handler.current()) return;
        if (canGoBack) window.history.back();
        else void App.exitApp();
      });
      if (cancelled) void listener.remove();
      else remove = () => void listener.remove();
    });
    return () => { cancelled = true; remove?.(); };
  }, []);
}
