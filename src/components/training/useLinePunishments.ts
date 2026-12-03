import { useEffect, useState } from "react";
import { acquireEngine, type EngineLease } from "../../lib/enginePool";
import { capturePunishment, skippedCapture, type LineStep, type Punishment } from "../../lib/hints";
import { EXERCISE_DEPTH, withPunishment } from "./exerciseConstants";

/**
 * Captures that the opponent avoids in the displayed line: the engine says what they would cost him, per position after his move.
 * When the player is already on the move concerned (`message` equal to its text), `setMessage` completes it immediately.
 */
export function useLinePunishments(
  lineSteps: LineStep[] | null,
  lineStartFen: string,
  setMessage: (update: (shown: string) => string) => void,
): Record<string, Punishment> {
  const [punishments, setPunishments] = useState<Record<string, Punishment>>({});
  useEffect(() => {
    if (!lineSteps) return;
    let lease: EngineLease | null = null;
    let live = true;
    void (async () => {
      for (const [index, step] of lineSteps.entries()) {
        if (step.own) continue;
        const capture = skippedCapture(lineSteps[index - 1]?.fen ?? lineStartFen, lineSteps.slice(index).map(({ uci }) => uci));
        if (!capture) continue;
        lease ??= acquireEngine();
        const punishment = capturePunishment(capture, await lease.evaluate(capture.after, EXERCISE_DEPTH, undefined, true), step.san);
        if (!live) return;
        if (!punishment) continue;
        setPunishments((known) => ({ ...known, [step.fen]: punishment }));
        // The player may already be on this move.
        setMessage((shown) => (shown === step.text ? withPunishment(step, punishment.text) : shown));
      }
    })().catch(() => undefined).finally(() => lease?.release());
    return () => {
      live = false;
      lease?.release();
    };
    // `setMessage` is a stable setState: only the line reruns the calculation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineSteps, lineStartFen]);
  return punishments;
}
