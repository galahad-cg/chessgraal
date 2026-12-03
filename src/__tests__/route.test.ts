import { describe, expect, it } from "vitest";
import { formatRoute, parseRoute } from "../lib/route";

describe("route", () => {
  it("inscrit le Bilan avec la partie, le coup et l'onglet d'origine", () => {
    const route = { tab: "results" as const, gameId: "lichess/ab 12", ply: 17, origin: "training" as const };
    expect(formatRoute(route)).toBe("#/review/lichess%2Fab%2012/17?from=training");
    expect(parseRoute(formatRoute(route))).toEqual(route);
    expect(parseRoute("#/bilan/lichess%2Fab%2012/17?depuis=entrainement")).toEqual(route);
    expect(parseRoute("#/review/x/5")).toEqual({ tab: "results", gameId: "x", ply: 5, origin: "library" });
  });

  it("relit les onglets et ignore les adresses inconnues", () => {
    expect(parseRoute(formatRoute({ tab: "training" }))).toEqual({ tab: "training" });
    expect(parseRoute("#/games")).toEqual({ tab: "library" });
    expect(parseRoute("#/parties")).toEqual({ tab: "library" });
    expect(parseRoute("#/entrainement")).toEqual({ tab: "training" });
    expect(parseRoute("")).toBeNull();
    expect(parseRoute("#/nimporte")).toBeNull();
    expect(parseRoute("#/bilan/%E0/3")).toBeNull();
  });
});
