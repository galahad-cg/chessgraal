import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Plural nouns the app counts. “fois” and “mois” are left out: they do not change in the singular. */
const NOUNS = [
  "ans", "années", "attaquants", "attempts", "captures", "cases", "characters", "cibles", "clics", "coups", "days", "défaites",
  "défenseurs", "demi-coups", "draws", "échecs", "endgames", "erreurs", "errors", "essais", "exercices", "exercises",
  "fautes", "fichiers", "files", "finales", "gains", "games", "half-moves", "heures", "hints", "hours", "indices", "jours",
  "lignes", "lines", "losses", "manches", "mates", "mats", "menaces", "minutes", "mistakes", "motifs", "moves", "niveaux",
  "nulles", "openings", "ouvertures", "parties", "patterns", "pawns", "pièces", "pièges", "pieces", "pions", "players",
  "plies", "points", "positions", "problèmes", "puzzles", "réponses", "replies", "résultats", "results", "réussites",
  "rounds", "séances", "secondes", "seconds", "semaines", "sessions", "squares", "successes", "targets", "tentatives",
  "threats", "times", "traps", "tries", "variantes", "variations", "victoires", "weeks", "wins", "years",
].join("|");

/** A value (`${…}`, `{name}` or a bold figure in JSX), then such a noun, possibly after one word (“grosses erreurs”) or in its own `{L(…)}`. */
const FIXED_PLURAL = new RegExp(`(?:\\$\\{[^{}]*\\}|\\{[\\w.]+\\}|</(?:b|strong)>)[ \\u00a0\\u202f](?:\\{L\\(["'\`])?(?:[\\p{L}-]+ )?(?:${NOUNS})(?![\\p{L}(=-])`, "gu");

/** Places that may keep a fixed plural, by file and dictionary key (or by the text found). */
const because = (why: string, places: string[]) => Object.fromEntries(places.map((place) => [place, why]));
const NEVER_ONE: Record<string, string> = {
  ...because("one is worded apart", [
    "src/components/AnalysisDock.tsx ${finished.gameIds.length} parties",
    "src/components/AnalysisDock.tsx ${finished.gameIds.length} games",
    "src/components/library/LibraryBulkToolbar.tsx ${count} parties",
    "src/components/training/TrainingCenter.tsx ${toAnalyze.length} dernières parties",
    "src/components/training/TrainingCenter.tsx ${toAnalyze.length} games",
    "src/components/training/TrainingCenter.tsx ${toAnalyze.length} parties",
    "src/components/library/LibraryBulkToolbar.tsx ${count} games",
    "src/components/library/LibrarySummary.tsx ${recentForm.length} dernières parties",
    "src/components/library/LibrarySummary.tsx ${recentForm.length} games",
    "src/components/training/WeekCard.tsx ${weeks.length} dernières semaines",
    "src/components/training/WeekCard.tsx ${weeks.length} weeks",
    "src/components/training/EndgameTrainer.tsx ${drills.length} endgames",
    "src/components/training/TrapTrainer.tsx ${TRAPS.length} traps",
    "src/lib/dailyGoal.ts ${streak} jours",
    "src/lib/dailyGoal.ts ${streak} days",
    "src/i18n/en.ts app.gamesDeleted",
    "src/i18n/fr.ts app.gamesDeleted",
    "src/i18n/en.ts settings.backupDaysMany",
    "src/i18n/fr.ts settings.backupDaysMany",
    "src/i18n/en.ts library.countMany",
    "src/i18n/fr.ts library.countMany",
    "src/i18n/en.ts an.slowMany",
    "src/i18n/fr.ts an.slowMany",
    "src/lib/hints/question.ts ${checks} échecs",
    "src/lib/hints/question.ts ${captures} captures",
  ]),
  ...because("a constant above 1", [
    "src/components/training/EndgameTrainer.tsx ${ENDGAME_DRAW_MOVES} coups",
    "src/components/training/EndgameTrainer.tsx ${ENDGAME_DRAW_MOVES} moves",
    "src/components/training/useCoachBubble.ts ${ENDGAME_DRAW_MOVES} coups",
    "src/components/training/useCoachBubble.ts ${ENDGAME_DRAW_MOVES} moves",
    "src/components/training/useExerciseSubmit.ts ${ENDGAME_DRAW_MOVES} coups",
    "src/components/training/useExerciseSubmit.ts ${ENDGAME_DRAW_MOVES} moves",
    "src/components/library/BulkAnalysisConfirm.tsx ${count} parties",
    "src/components/library/BulkAnalysisConfirm.tsx ${count} games",
    "src/components/training/TimedPuzzles.tsx ${TIMED_MAX_ERRORS} erreurs",
    "src/components/training/TimedPuzzles.tsx ${TIMED_MAX_ERRORS} mistakes",
    "src/components/training/TrainingCards.tsx ${PUZZLE_SESSION_SIZE} exercices",
    "src/components/training/TrainingCards.tsx ${PUZZLE_SESSION_SIZE} mixed exercises",
    "src/components/training/TrainingCards.tsx ${DRILL_ROUNDS} exercices",
    "src/components/training/TrainingCards.tsx ${DRILL_ROUNDS} exercises",
    "src/components/training/TrainingCards.tsx ${DRILL_ROUNDS} random exercises",
    "src/components/training/TrainingCards.tsx ${ENDGAME_SESSION_SIZE} exercices",
    "src/components/training/TrainingCards.tsx ${ENDGAME_SESSION_SIZE} exercises",
    "src/components/training/TrainingCards.tsx ${TIMED_DURATION_MS / 60_000} minutes",
    "src/components/training/TrainingCards.tsx ${TIMED_MAX_ERRORS} erreurs",
    "src/components/training/TrainingCards.tsx ${TIMED_MAX_ERRORS} mistakes",
    "src/components/training/TrainingShortcuts.tsx ${DRILL_ROUNDS} exercices",
    "src/components/training/TrainingShortcuts.tsx ${DRILL_ROUNDS} exercises",
    "src/lib/diagnostic.ts ${MIN_GAMES_FOR_DIAGNOSIS} parties",
    "src/lib/diagnostic.ts ${MIN_GAMES_FOR_DIAGNOSIS} analysed games",
  ]),
  ...because("at least 2 where it is shown", [
    "src/components/training/rejectedMoveFeedback.ts ${candidateMateLength} coups",
    "src/components/training/rejectedMoveFeedback.ts ${candidateMateLength} moves",
    "src/i18n/en.ts acc.summary",
    "src/i18n/fr.ts acc.summary",
    "src/lib/diagnosticOpenings.ts ${stat.games} games",
    "src/lib/diagnosticOpenings.ts ${stat.exits} parties",
    "src/lib/hints/core.ts ${count} coups",
    "src/lib/hints/core.ts ${count} moves",
    "src/lib/hints/question.ts ${count} times",
    "src/lib/hints/reply.ts ${weak.attackers} times",
    "src/lib/hints/reply.ts ${behind} points",
    "src/lib/hints/solution.ts ${hindered.lost} cases",
    "src/lib/hints/solution.ts ${hindered.lost} squares",
    "src/lib/hints/solution.ts ${gained} cases",
    "src/lib/hints/solution.ts ${gained} squares",
    "src/lib/hints/solution.ts ${caged.ply / 2} coups",
    "src/lib/hints/solution.ts ${caged.ply / 2} moves",
    "src/lib/hints/solution.ts ${queening.moves} coups",
    "src/lib/hints/solution.ts ${queening.moves} moves",
    "src/lib/recurringFlaw.ts ${worst.numbers.length} times",
    "src/lib/stockfish.ts ${depth} plies",
    "src/lib/tacticThemes.ts ${stats.faults} fautes",
  ]),
  ...because("“moves” is a verb here", [
  ]),
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function fixedPlurals(line: string): string[] {
  if (/^\s*(\/\/|\/?\*)/.test(line)) return [];
  return Array.from(line.matchAll(FIXED_PLURAL), (match) => match[0]);
}

describe("counts written with a fixed plural", () => {
  const found = new Set<string>();
  for (const file of sourceFiles(join(process.cwd(), "src"))) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const key = line.match(/^\s*"([\w.]+)":/)?.[1];
      for (const text of fixedPlurals(line)) found.add(`${relative(process.cwd(), file).replaceAll("\\", "/")} ${key ?? text}`);
    }
  }

  it("spots “1 moves” and lets “(s)” through", () => {
    expect(fixedPlurals("L(`Mat en ${moves} coups`, `Mate in ${moves} moves`)")).toEqual(["${moves} coups", "${moves} moves"]);
    expect(fixedPlurals('"stat.games": "{games} analysed games",')).toEqual(["{games} analysed games"]);
    expect(fixedPlurals("<strong>{count}</strong> parties")).toEqual(["</strong> parties"]);
    expect(fixedPlurals("{moves} {L('coups', 'moves')}")).toEqual(["{moves} {L('coups"]);
    expect(fixedPlurals("`${count} coup(s), ${other} grosse(s) erreur(s)`")).toEqual([]);
    expect(fixedPlurals("<Board squares={squares} pieces={pieces} />")).toEqual([]);
  });

  // A new one: write “(s)” (agreed by `t()` and `L()`), or list it in NEVER_ONE with why it cannot be 1.
  it("every count that can be 1 agrees", () => {
    expect([...found].filter((place) => !(place in NEVER_ONE))).toEqual([]);
  });

  it("the list of exceptions keeps no place that is gone", () => {
    expect(Object.keys(NEVER_ONE).filter((place) => !found.has(place))).toEqual([]);
  });
});
