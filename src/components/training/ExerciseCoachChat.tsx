import type { ComponentProps, ContextType } from "react";
import { LifeReactionContext } from "../review/GalahadReactions";
import { L } from "../../lib/hints/core";
import { plainCoachText } from "../../lib/coachText";
import { spokenLines } from "../../lib/speech";
import { CoachBubble, TermOpenContext, TypedText, type CoachEntry } from "./ExerciseFeedback";
import { alignCoachWithBoard } from "./useCoachChat";
import { opponentTurn, yourTurn } from "./exerciseConstants";

/** Bubble that announces the mate (“Échec et mat (Dd8#) !”): the mate sound is heard, Galahad does not also read it. */
const MATE_ANNOUNCEMENT = /^(Échec et mat|Checkmate)( \([^)]*\))? ?!?$/i;

/** Galahad in the exercise: a single bubble at a time, replaced (and re-animated) at every new coach message. */
export default function ExerciseCoachChat({ bubble, mood, engineLine, stepHead, bubbleBody, typing, asleep, avatarStyle, white, avatarAction, onTermOpen, mateReaction }: {
  bubble: CoachEntry;
  mood: ComponentProps<typeof CoachBubble>["mood"];
  /** Engine score line split off the bubble text (`[1]` is the line itself). */
  engineLine: RegExpExecArray | null;
  stepHead: string | null | undefined;
  bubbleBody: string;
  typing: boolean;
  asleep: boolean;
  avatarStyle: ComponentProps<typeof CoachBubble>["avatarStyle"];
  white: boolean;
  avatarAction: ComponentProps<typeof CoachBubble>["avatarAction"];
  onTermOpen: ContextType<typeof TermOpenContext>;
  mateReaction: ContextType<typeof LifeReactionContext>;
}) {
  const silent = bubble.text === opponentTurn() || bubble.text === yourTurn() || MATE_ANNOUNCEMENT.test(bubble.text);
  return (
    <div className="coach-chat" ref={alignCoachWithBoard} role="log" aria-live="polite" aria-label={L("Messages du coach", "Coach messages")}>
      <TermOpenContext.Provider value={onTermOpen}>
      <LifeReactionContext.Provider value={mateReaction}>
      <CoachBubble key={bubble.key} mood={mood} tone={bubble.tone} verdict={bubble.verdict} typing={typing} asleep={asleep} avatarStyle={avatarStyle} white={white} avatarAction={avatarAction} speech={silent ? undefined : spokenLines(stepHead, bubbleBody)}>
        {bubbleBody && <TypedText className={stepHead ? "coach-step-body" : undefined} text={bubbleBody} />}
        {engineLine && <p className="coach-engine">{plainCoachText(engineLine[1])}</p>}
        {bubble.note && <p className="coach-lesson">{plainCoachText(bubble.note)}</p>}
      </CoachBubble>
      </LifeReactionContext.Provider>
      </TermOpenContext.Provider>
    </div>
  );
}
