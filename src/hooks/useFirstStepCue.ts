import { useEffect, useState } from "react";

/**
 * Invitation to advance a line just opened: true as long as the line is open, at the start, and no step has been taken.
 * The first step turns it off for good (going back to the start does not turn it on again); it restarts at the next opening.
 */
export function useFirstStepCue(open: boolean, atStart: boolean): boolean {
  const [stepped, setStepped] = useState(false);
  useEffect(() => {
    if (!open) setStepped(false);
    else if (!atStart) setStepped(true);
  }, [open, atStart]);
  return open && atStart && !stepped;
}
