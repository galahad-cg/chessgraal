import type { ComponentProps, ContextType } from "react";
import { LifeReactionContext } from "../review/GalahadReactions";
import { L } from "../../lib/hints/core";
import { plainCoachText } from "../../lib/coachText";
import { spokenLines } from "../../lib/speech";
import { CoachBubble, foldPoint, MoreLines, TermOpenContext, TypedText, type CoachEntry } from "./ExerciseFeedback";
import { alignCoachWithBoard } from "./useCoachChat";
import { opponentTurn, yourTurn } from "./exerciseConstants";

/** Bubble that announces the mate (“Échec et mat (Dd8#) !”): the mate sound is heard, Galahad does not also read it. */
const MATE_ANNOUNCEMENT = /^(Échec et mat|Checkmate)( \([^)]*\))? ?!?$/i;

/** Line budget: the end of the bubble (rest of the text, engine score) waits behind “Voir plus”. The lesson (`bubble.note`) always stays visible. */
function foldBody(bubbleBody: string, engine: string | undefined) {
  const bodyLines = bubbleBody.split("\n");
  const blocks = [...bodyLines, ...(engine !== undefined ? [engine] : [])];
  const cut = foldPoint(blocks);
  if (cut >= blocks.length) return { visible: bubbleBody, folded: null };
  return {
    visible: bodyLines.slice(0, cut).join("\n"),
    folded: { body: bodyLines.slice(cut).join("\n"), engine: engine && cut <= bodyLines.length ? engine : "" },
  };
}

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
  const body = foldBody(bubbleBody, engineLine?.[1]);
  const silent = bubble.text === opponentTurn() || bubble.text === yourTurn() || MATE_ANNOUNCEMENT.test(bubble.text);
  return (
    <div className="coach-chat" ref={alignCoachWithBoard} role="log" aria-live="polite" aria-label={L("Messages du coach", "Coach messages")}>
      <TermOpenContext.Provider value={onTermOpen}>
      <LifeReactionContext.Provider value={mateReaction}>
      <CoachBubble key={bubble.key} mood={mood} tone={bubble.tone} verdict={bubble.verdict} typing={typing} asleep={asleep} avatarStyle={avatarStyle} white={white} avatarAction={avatarAction} speech={silent ? undefined : spokenLines(stepHead, bubbleBody)}>
        {body.visible && <TypedText className={stepHead ? "coach-step-body" : undefined} text={body.visible} />}
        {body.folded && (
          <MoreLines id={bubble.key}>
            {body.folded.body && <TypedText className="coach-engine" text={body.folded.body} />}
            {body.folded.engine && <p className="coach-engine">{plainCoachText(body.folded.engine)}</p>}
          </MoreLines>
        )}
        {!body.folded && engineLine && <p className="coach-engine">{plainCoachText(engineLine[1])}</p>}
        {bubble.note && <p className="coach-lesson">{plainCoachText(bubble.note)}</p>}
      </CoachBubble>
      </LifeReactionContext.Provider>
      </TermOpenContext.Provider>
    </div>
  );
}
