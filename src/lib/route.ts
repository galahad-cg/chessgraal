import type { AppTab } from "../components/AppNavigation";

/** Screen displayed, written in the address: a refresh reopens it and the « back » button returns to it. */
export type Route =
  | { tab: Exclude<AppTab, "results" | "settings"> }
  | { tab: "results"; gameId: string | null; ply: number; origin: "library" | "training" };

const SLUGS: Record<Exclude<AppTab, "results" | "settings">, string> = {
  library: "games",
  import: "import",
  training: "training",
  position: "position",
};

/** Old addresses (in French), still recognised: a bookmark or a restored tab keeps working. */
const LEGACY_SLUGS: Record<string, keyof typeof SLUGS> = { parties: "library", importer: "import", entrainement: "training" };

export function formatRoute(route: Route): string {
  if (route.tab !== "results") return `#/${SLUGS[route.tab]}`;
  if (!route.gameId) return "#/review";
  const from = route.origin === "training" ? "?from=training" : "";
  return `#/review/${encodeURIComponent(route.gameId)}/${route.ply}${from}`;
}

/** The Review opens on the starting position (board set up, ply 0) and goes up to the last move. */
export function clampReviewPly(ply: number, moveCount: number): number {
  return Math.min(Math.max(ply, 0), moveCount);
}

/** `null`: empty or unknown address (the application then starts on the list of games). */
export function parseRoute(hash: string): Route | null {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [slug, id, ply] = path.split("/");
  if (slug === "review" || slug === "bilan") {
    let gameId: string | null = null;
    try {
      gameId = id ? decodeURIComponent(id) : null;
    } catch {
      return null;
    }
    const params = new URLSearchParams(query);
    const origin = params.get("from") === "training" || params.get("depuis") === "entrainement" ? "training" : "library";
    return { tab: "results", gameId, ply: Math.max(0, Number.parseInt(ply ?? "0", 10) || 0), origin };
  }
  const tab = (Object.keys(SLUGS) as (keyof typeof SLUGS)[]).find((key) => SLUGS[key] === slug);
  const legacy = LEGACY_SLUGS[slug];
  return tab ? { tab } : legacy ? { tab: legacy } : null;
}
