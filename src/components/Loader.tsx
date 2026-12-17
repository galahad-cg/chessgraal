import { CoachAvatarBadge } from "./training/ExerciseFeedback";
import { L } from "../lib/hints/core";

/**
 * Loading indicator in the centre of the screen: Galahad (avatar chosen in the Settings) surrounded by a spinning ring.
 * The ring is a separate element, rotated by the compositor: the avatar's SVG ring is animated on the main thread and froze
 * while training was mounting (busy page).
 */
export function Loader() {
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="loader-badge">
        <CoachAvatarBadge size={72} />
        <svg className="loader-ring" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="7 3.2 2 3.2" aria-hidden="true" focusable="false">
          <circle cx="16" cy="16" r="14" />
        </svg>
      </div>
      <span className="loader-label">{L("Chargement…", "Loading…")}</span>
    </div>
  );
}
