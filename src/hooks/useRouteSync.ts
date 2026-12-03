import { useEffect, useRef, type MutableRefObject } from "react";
import type { AppTab } from "../components/AppNavigation";
import type { ReviewResult } from "../lib/types";
import { formatRoute, parseRoute, type Route } from "../lib/route";

/**
 * The address follows the screen, the game and the Review move; changing move replaces the history entry instead of stacking a new one.
 * The browser's back (`popstate`) reopens the screen written in the address through `applyRoute`.
 */
export function useRouteSync({ activeTab, index, result, openGameIdRef, reviewOrigin, applyRoute }: {
  activeTab: AppTab;
  index: number;
  result: ReviewResult | null;
  openGameIdRef: MutableRefObject<string | null>;
  reviewOrigin: "library" | "training";
  applyRoute: (route: Route | null) => string;
}) {
  const applyRouteRef = useRef(applyRoute);
  applyRouteRef.current = applyRoute;
  const routeWrittenRef = useRef(false);
  useEffect(() => {
    const route: Route = activeTab === "results"
      ? { tab: "results", gameId: result ? openGameIdRef.current : null, ply: index, origin: reviewOrigin }
      : { tab: activeTab === "settings" ? "library" : activeTab };
    const next = formatRoute(route);
    if (next === window.location.hash) return;
    const shown = parseRoute(window.location.hash);
    const sameGame = shown?.tab === "results" && route.tab === "results" && shown.gameId === route.gameId;
    // First write (empty address or Review not found at load): we fix the current entry.
    if (sameGame || !routeWrittenRef.current) window.history.replaceState(window.history.state, "", next);
    else window.history.pushState(null, "", next);
    routeWrittenRef.current = true;
  }, [activeTab, index, result, reviewOrigin, openGameIdRef]);
  useEffect(() => {
    const restore = () => {
      const shown = applyRouteRef.current(parseRoute(window.location.hash));
      if (shown !== window.location.hash) window.history.replaceState(window.history.state, "", shown);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
}
