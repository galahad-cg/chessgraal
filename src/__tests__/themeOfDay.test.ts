import type { PuzzleLogEntry } from "../lib/puzzles";
import type { TacticThemeId } from "../lib/tacticThemes";
import { pickThemeOfDay, themeDoneToday, themeOfDay } from "../lib/themeOfDay";
import type { ThemeRatings } from "../lib/themeRatings";

const themes: TacticThemeId[] = ["mate", "fork", "pin", "skewer"];
const rated = (rating: number, played = 12) => ({ rating, played, medal: null });
const ratings: ThemeRatings = { mate: rated(1500), fork: rated(1100), pin: rated(1200), skewer: rated(900, 4) };
const none = new Set<TacticThemeId>();

beforeEach(() => localStorage.clear());

describe("theme of the day", () => {
  it("takes a signal missed in the games, then the lowest Elo that counts, then a theme to discover", () => {
    expect(pickThemeOfDay(themes, ratings, new Set(["mate"]), "d", null)).toMatchObject({ theme: "mate", reason: "missed" });
    expect(pickThemeOfDay(themes, ratings, none, "d", null)).toMatchObject({ theme: "fork", reason: "lowest" });
    expect(pickThemeOfDay(themes, { pin: rated(1200, 4) }, none, "d", null)).toMatchObject({ theme: "pin", reason: "discover" });
  });

  it("stays the same all day, and changes the next one", () => {
    const monday = new Date(2026, 10, 16, 9);
    expect(themeOfDay(themes, { ...ratings, skewer: rated(1300) }, none, monday)?.theme).toBe("fork");
    const better = { ...ratings, fork: rated(1450), skewer: rated(1300) };
    expect(themeOfDay(themes, better, none, new Date(2026, 10, 16, 20))?.theme).toBe("fork");
    expect(themeOfDay(themes, { ...better, fork: rated(1000) }, none, new Date(2026, 10, 17, 9))?.theme).toBe("pin");
  });

  it("counts today's puzzles of that theme, up to a session", () => {
    const entry = (theme: TacticThemeId, day: number): PuzzleLogEntry => ({ id: "a", theme, puzzleRating: 1200, ok: false, ratingAfter: 1200, at: new Date(2026, 10, day, 12).toISOString() });
    const today = { day: "2026-11-17", theme: "fork", reason: "lowest" } as const;
    expect(themeDoneToday([entry("fork", 17), entry("pin", 17), entry("fork", 16)], today)).toBe(1);
    expect(themeDoneToday(Array.from({ length: 14 }, () => entry("fork", 17)), today)).toBe(10);
  });
});
