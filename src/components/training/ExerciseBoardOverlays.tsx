import type { ComponentProps } from "react";
import { BestMovesArrows, ContestLines, SquareBadges, VerdictBadge } from "../review/BoardOverlays";
import PromotionPicker from "../board/PromotionPicker";
import { ANSWER_KEYS } from "../../lib/hints";
import { ARROW_COLORS, OpponentArrows } from "./OpponentChoices";
import type { OpponentChoice, OpponentQuestion } from "../../lib/hints";
import type { TacticIllustration } from "../../lib/tacticIllustration";
import type { LineCue } from "../../lib/hints";
import type { MoveClass } from "../../lib/types";
import { CUE_COLORS } from "./exerciseConstants";
import type { Tentative, WrongAttempt } from "./exerciseTypes";

type Orientation = ComponentProps<typeof BestMovesArrows>["orientation"];
const RED = "#e5484d";
const DEFENDERS = "var(--arrow-cue, #8cc4ff)";
// The arrows drawn by the player (right click or drag): the orange of the board arrows, never the green of a good move.
const TRACED = "#ffaa00";

/** Arrows, contestation lines, verdict badges and promotion choice placed on the exercise board. */
export default function ExerciseBoardOverlays({
  orientation,
  showSolution,
  lineIndex,
  expectedUci,
  wrong,
  arrowsEnabled,
  asksQuestion,
  question,
  quizChoices,
  hoveredChoice = null,
  refusedChoices = [],
  weaknessChoices = null,
  candidateArrows = null,
  blindArrows = null,
  dragArrow = null,
  reveal,
  matedKing,
  exploring,
  exploreVerdict,
  tentative,
  cue,
  termShown,
  finished,
  verdict,
  promotion,
}: {
  orientation: Orientation;
  showSolution: boolean;
  lineIndex: number | null;
  /** Move expected at this stage (solution arrow). */
  expectedUci: string | null | undefined;
  wrong: WrongAttempt | null;
  /** « Arrows » setting: without it, no arrow for a refused move or a question. */
  arrowsEnabled: boolean;
  asksQuestion: boolean;
  question: OpponentQuestion | null;
  /** Answers to « Que répond l'adversaire ? » after a refused move, as long as they are asked. */
  quizChoices?: OpponentChoice[] | null;
  /** A–D answer hovered: its arrow stays sharp, the others fade. */
  hoveredChoice?: number | null;
  /** Indexes of the answers already refused: their arrow is no longer drawn. */
  refusedChoices?: number[];
  /** « Tes échecs et tes prises ? »: the moves shown by the player, then those that were missing. */
  /** « Où est sa faiblesse ? »: a coloured lettered badge on the piece of each answer. */
  weaknessChoices?: OpponentChoice[] | null;
  candidateArrows?: { found: string[]; missed: string[] } | null;
  /** Blind calculation: the half-moves calculated by the player, then the real line when they deviate. */
  blindArrows?: { played: string[]; line: string[] } | null;
  /** Arrow being drawn during a drag (arrow exercises), from the piece's square to the hovered square. */
  dragArrow?: string | null;
  /** What the wrong answer shows on the board (the real move in red), as long as Galahad says it. A right answer leaves no arrow. */
  reveal: (OpponentQuestion["reveal"] & { correct?: boolean }) | null;
  matedKing: string | null;
  exploring: boolean;
  /** Verdict of the displayed move in « Continuer la partie » mode. */
  exploreVerdict: MoveClass | undefined;
  tentative: Tentative | null;
  cue: LineCue | null;
  termShown: TacticIllustration | null;
  finished: boolean;
  verdict: MoveClass | null;
  promotion: ComponentProps<typeof PromotionPicker> | null;
}) {
  const showArrows = Boolean(wrong) && arrowsEnabled;
  return (
    <>
      {showSolution && (lineIndex === null || lineIndex < 0) && expectedUci && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} arrows={[{ uci: expectedUci, rank: 0 }]} />
      )}
      {/* Move that is only acceptable: the best move, the one that was not found, is marked with an arrow as long as the line is not browsed. */}
      {finished && !exploring && verdict === "good" && lineIndex === null && arrowsEnabled && expectedUci && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} arrows={[{ uci: expectedUci, rank: 0 }]} />
      )}
      {wrong?.refutationUci && showArrows && lineIndex === null && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={RED} arrows={[{ uci: wrong.refutationUci, rank: 0 }]} />
      )}
      {asksQuestion && question && arrowsEnabled && <OpponentArrows choices={question.choices.map((choice, index) => (refusedChoices.includes(index) ? { ...choice, uci: undefined } : choice))} orientation={orientation} highlighted={hoveredChoice} />}
      {quizChoices && arrowsEnabled && <OpponentArrows choices={quizChoices} orientation={orientation} highlighted={hoveredChoice} />}
      {weaknessChoices && arrowsEnabled && <SquareBadges orientation={orientation} badges={weaknessChoices.flatMap((choice, index) => choice.square ? [{ square: choice.square, letter: ANSWER_KEYS[index], color: ARROW_COLORS[index] }] : [])} />}
      {candidateArrows && arrowsEnabled && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={TRACED} arrows={candidateArrows.found.map((uci) => ({ uci, rank: 0 }))} />
      )}
      {candidateArrows && arrowsEnabled && candidateArrows.missed.length > 0 && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={RED} arrows={candidateArrows.missed.map((uci) => ({ uci, rank: 0 }))} />
      )}
      {blindArrows && arrowsEnabled && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={TRACED} arrows={blindArrows.played.map((uci) => ({ uci, rank: 0 }))} />
      )}
      {blindArrows && arrowsEnabled && blindArrows.line.length > 0 && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={RED} arrows={blindArrows.line.map((uci) => ({ uci, rank: 0 }))} />
      )}
      {dragArrow && arrowsEnabled && <BestMovesArrows orientation={orientation} highlightedRank={null} color={TRACED} arrows={[{ uci: dragArrow, rank: 0 }]} />}
      {reveal && "uci" in reveal && <BestMovesArrows orientation={orientation} highlightedRank={null} color={reveal.correct ? undefined : RED} arrows={[{ uci: reveal.uci, rank: 0 }]} />}
      {reveal && "square" in reveal && (
        <>
          <ContestLines orientation={orientation} target={reveal.square} from={reveal.attackerSquares} color={RED} />
          <ContestLines orientation={orientation} target={reveal.square} from={reveal.defenderSquares} color={DEFENDERS} opacity={0.85} dashed />
        </>
      )}
      {matedKing && lineIndex === null && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
      {!matedKing && exploring && exploreVerdict && tentative && (
        <VerdictBadge square={tentative.uci.slice(2, 4)} orientation={orientation} classification={exploreVerdict} />
      )}
      {cue && <BestMovesArrows orientation={orientation} highlightedRank={null} color={CUE_COLORS[cue.kind]} arrows={[{ uci: cue.uci, rank: 0 }]} />}
      {termShown && <BestMovesArrows orientation={orientation} highlightedRank={null} color={RED} arrows={termShown.arrows.map((uci) => ({ uci, rank: 0 }))} />}
      {!cue && !termShown && !matedKing && ((finished && !exploring) || (wrong && lineIndex === null)) && verdict && tentative && (
        <VerdictBadge square={tentative.uci.slice(2, 4)} orientation={orientation} classification={verdict} />
      )}
      {wrong?.balance && showArrows && lineIndex === null && (
        <>
          <ContestLines orientation={orientation} target={wrong.balance.square} from={wrong.balance.attackerSquares} color={RED} />
          <ContestLines orientation={orientation} target={wrong.balance.square} from={wrong.balance.defenderSquares} color={DEFENDERS} opacity={0.85} dashed />
        </>
      )}
      {promotion && <PromotionPicker {...promotion} />}
    </>
  );
}
