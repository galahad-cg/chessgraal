import { describe, expect, it } from "vitest";
import { nextTip, parseSeenTips, serializeSeenTips, type GestureTip } from "../lib/gestureTips";

const none = new Set<GestureTip>();

describe("gesture tips", () => {
  it("keeps the old « everything seen » value and round-trips the list", () => {
    expect(parseSeenTips("1").size).toBe(3);
    expect(parseSeenTips(null).size).toBe(0);
    expect(serializeSeenTips(parseSeenTips("note,arrows,junk"))).toBe("arrows,note");
  });

  it("waits until the user has stepped into the game", () => {
    expect(nextTip(none, { coach: true, ply: 0, lastDismissPly: null })).toBeNull();
    expect(nextTip(none, { coach: true, ply: 1, lastDismissPly: null })).toBeNull();
    expect(nextTip(none, { coach: true, ply: 2, lastDismissPly: null })).toBe("slot");
  });

  it("goes one tip at a time, the next one on another position", () => {
    const seen = new Set<GestureTip>(["slot"]);
    expect(nextTip(seen, { coach: true, ply: 2, lastDismissPly: 2 })).toBeNull();
    expect(nextTip(seen, { coach: true, ply: 3, lastDismissPly: 2 })).toBe("note");
  });

  it("never proposes the arrow in the Review (it belongs to the exercises that ask for one)", () => {
    expect(nextTip(new Set<GestureTip>(["slot", "note"]), { coach: true, ply: 5, lastDismissPly: null })).toBeNull();
  });

  it("skips the slot swipe when Galahad's slot is not displayed", () => {
    expect(nextTip(none, { coach: false, ply: 3, lastDismissPly: 2 })).toBe("note");
    expect(nextTip(new Set<GestureTip>(["note"]), { coach: false, ply: 3, lastDismissPly: 2 })).toBeNull();
  });
});
