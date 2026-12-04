/** Board gestures of the phone Review, taught one at a time. */
export type GestureTip = "arrows" | "slot" | "note";

const ALL_TIPS: readonly GestureTip[] = ["arrows", "slot", "note"];
/** The Review has to be underway before any tip: not over the very first position, nor over the opening spotlight. */
export const FIRST_TIP_PLY = 2;

/** Tips already seen. The first version stored "1" for « everything seen »; the key is kept. */
export function parseSeenTips(raw: string | null): Set<GestureTip> {
  if (raw === "1") return new Set(ALL_TIPS);
  return new Set(ALL_TIPS.filter((tip) => (raw ?? "").split(",").includes(tip)));
}

export function serializeSeenTips(seen: ReadonlySet<GestureTip>): string {
  return ALL_TIPS.filter((tip) => seen.has(tip)).join(",");
}

/**
 * The tip to show now, if any: the first one not yet seen (the slot swipe only when Galahad's slot is displayed),
 * once the user has stepped into the game, and never twice on the same position (one tip, then the user moves on, then the next).
 */
export function nextTip(seen: ReadonlySet<GestureTip>, opts: { coach: boolean; ply: number; lastDismissPly: number | null }): GestureTip | null {
  if (opts.ply < FIRST_TIP_PLY || opts.ply === opts.lastDismissPly) return null;
  return ALL_TIPS.find((tip) => !seen.has(tip) && (tip !== "slot" || opts.coach)) ?? null;
}
