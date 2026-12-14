import type { ReviewMove } from "../../lib/types";
import type { ExerciseContext } from "./ExercisePanel";
import { getCapturedPieces } from "../../lib/captured";
import { clockAfterPlies, formatClock, inspectClocks } from "../../lib/clocks";
import { positionKey, type PracticeItem } from "../../lib/trainingQueue";
import { matchOpening, theoryExitNote, type OpeningTable } from "../../lib/openings";
import { WEAKNESS_META, type WeaknessId } from "../../lib/diagnostic";

/** Context of the original game for the exercise board (same information as in the Review). */
export function exerciseContextFor(activeMove: ReviewMove | null, { latestItems, themesByKey, openingTable, motifs }: {
  latestItems: PracticeItem[];
  themesByKey: Map<string, WeaknessId[]>;
  openingTable: OpeningTable | null;
  /** Motif statistics, once computed (undefined before). */
  motifs: ExerciseContext["motifs"] | undefined;
}): ExerciseContext | undefined {
  if (!activeMove) return undefined;
  if (activeMove.puzzle) return { previousMoveUci: activeMove.puzzle.setupUci };
  if (activeMove.repertoire) return { previousMoveUci: activeMove.repertoire.setupUci ?? undefined };
  const key = positionKey(activeMove);
  const item = latestItems.find((candidate) => candidate.move && positionKey(candidate.move) === key);
  if (!item) return undefined;
  const context: ExerciseContext = { players: item.players, ...(motifs ? { motifs } : {}) };
  const themes = themesByKey.get(key) ?? [];
  const themeId = themes[0];
  if (themeId) {
    const meta = WEAKNESS_META[themeId];
    context.theme = { id: themeId, title: meta.title, rule: meta.rule, tips: meta.tips };
  }
  const review = item.sourceReview;
  if (!review) return context;
  const plies = activeMove.ply - 1; // moves played before the exercise position
  const book = openingTable ? matchOpening(review.moves.map((reviewMove) => reviewMove.fenAfter), openingTable) : null;
  if (book && activeMove.ply === book.lastTheoryPly + 1) context.theoryNote = theoryExitNote(book, true);
  context.captured = getCapturedPieces(review, plies);
  context.lead = review.moves.slice(0, plies).map((reviewMove) => reviewMove.fenBefore);
  context.previousMoveUci = plies >= 1 ? review.moves[plies - 1]?.uci : undefined;
  if (item.sourcePgn) {
    const inspection = inspectClocks(item.sourcePgn, review.game.moves, review.game.headers);
    const label = (color: "w" | "b") => {
      const seconds = inspection.clocks ? clockAfterPlies(inspection.clocks, plies, color) : null;
      return seconds === null ? "--:--" : formatClock(seconds);
    };
    context.clocks = { w: label("w"), b: label("b"), note: inspection.status !== "ok" ? inspection.detail : undefined };
  }
  return context;
}
