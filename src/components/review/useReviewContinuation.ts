import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { useLineEndMoves } from "../../hooks/useLineEndMoves";

/**
 * What › does past the last move of a line of the Review, as in Position: at the end of an open variation (or of an
 * explored move's continuation) the engine's lines are computed and the best one carries it on; after moves played
 * by hand, with nothing left to replay, the continuation of the last one is opened.
 */
export function useReviewContinuation({ candidates, exploration, explorationPly, setExplorationPly, explorationReplay, previewPly, previewFen, extendExploration, masked, depth, count }: {
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  explorationPly: number | null;
  setExplorationPly: (ply: number | null) => void;
  explorationReplay: { moves: unknown[] } | null;
  previewPly: number | null;
  previewFen: string | null;
  extendExploration: (more: string[]) => void;
  /** “Masquer les coups”: nothing of what follows is shown. */
  masked: boolean;
  depth: number;
  count: number;
}) {
  const line = candidates.selected !== null ? candidates.selectedLine : null;
  const endFen = explorationPly !== null
    ? (previewPly === explorationReplay?.moves.length ? previewFen : null)
    : line && candidates.ply >= line.pv.length ? candidates.lineFen : null;
  const endLines = useLineEndMoves(endFen, depth, count);
  const openReply = !masked && explorationPly === null && candidates.selected === null && exploration.moves.length > 0 && !exploration.canRedo && Boolean(explorationReplay?.moves.length);
  const continueLine = () => {
    if (openReply) { setExplorationPly(1); return; }
    const more = endLines[0]?.pv;
    if (!more) return;
    if (explorationPly !== null) extendExploration(more);
    else candidates.extendLine(more);
  };
  const endArrows: { moves: string[]; side: "w" | "b" } = { moves: endLines.map((found) => found.pv[0]), side: endFen?.split(" ")[1] === "b" ? "b" : "w" };
  return { canContinue: openReply || endLines.length > 0, continueLine, endArrows };
}
