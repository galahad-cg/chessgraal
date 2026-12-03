import { useEffect } from "react";

/** Marks the shared board location (`stage`) as idle as long as no exercise is started: on mobile, the CSS then hides the board to leave the list at the top. */
export function useIdleStage(stage: HTMLElement | null, idle: boolean) {
  useEffect(() => {
    if (!stage) return;
    if (idle) stage.dataset.idle = "true"; else delete stage.dataset.idle;
    return () => { delete stage.dataset.idle; };
  }, [stage, idle]);
}
