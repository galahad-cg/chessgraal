/** Phone gestures, taught one at a time, each where it is useful: the slot swipe and the note in the Review, the arrow in the exercises that ask for one. */
export type GestureTip = "arrows" | "slot" | "note";

const ALL_TIPS: readonly GestureTip[] = ["arrows", "slot", "note"];
const REVIEW_TIPS: readonly GestureTip[] = ["slot", "note"];
const KEY = "chessgraal-review-gesture-hint-v1";
/** The Review has to be underway before any tip: not over the very first position, nor over the opening spotlight. */
export const FIRST_TIP_PLY = 2;

/** Tips already seen. The first version stored "1" for « everything seen »; the key is kept. */
export function parseSeenTips(raw: string | null): Set<GestureTip> {
  if (raw === "1") return new Set(ALL_TIPS);
  return new Set(ALL_TIPS.filter((tip) => (raw ?? "").split(",").includes(tip)));
}

/** Tips already seen, from storage (nothing to teach when storage is unavailable). */
export function loadSeenTips(): Set<GestureTip> {
  try { return parseSeenTips(localStorage.getItem(KEY)); } catch { return new Set(ALL_TIPS); }
}

/** Marks a tip as seen (the others stay as stored); returns the new set. */
export function markTipSeen(tip: GestureTip): Set<GestureTip> {
  const seen = loadSeenTips().add(tip);
  try { localStorage.setItem(KEY, serializeSeenTips(seen)); } catch { /* storage unavailable: the tip will come back */ }
  return seen;
}

export function serializeSeenTips(seen: ReadonlySet<GestureTip>): string {
  return ALL_TIPS.filter((tip) => seen.has(tip)).join(",");
}

/**
 * The Review tip to show now, if any: the first one not yet seen (the slot swipe only when Galahad's slot is displayed),
 * once the user has stepped into the game, and never twice on the same position (one tip, then the user moves on, then the next).
 */
export function nextTip(seen: ReadonlySet<GestureTip>, opts: { coach: boolean; ply: number; lastDismissPly: number | null }): GestureTip | null {
  if (opts.ply < FIRST_TIP_PLY || opts.ply === opts.lastDismissPly) return null;
  return REVIEW_TIPS.find((tip) => !seen.has(tip) && (tip !== "slot" || opts.coach)) ?? null;
}
