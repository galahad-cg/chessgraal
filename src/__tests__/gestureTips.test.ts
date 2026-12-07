import { describe, expect, it } from "vitest";
import { nextTip, parseSeenTips, serializeSeenTips, type GestureTip } from "../lib/gestureTips";

const none = new Set<GestureTip>();

describe("gesture tips", () => {
  it("keeps the old « everything seen » value and round-trips the list", () => {
    expect(parseSeenTips("1").size).toBe(2);
    expect(parseSeenTips(null).size).toBe(0);
    expect(serializeSeenTips(parseSeenTips("note,slot,arrows,junk"))).toBe("arrows,note");
  });

  it("waits until the user has stepped into the game", () => {
    expect(nextTip(none, { ply: 0, lastDismissPly: null })).toBeNull();
    expect(nextTip(none, { ply: 1, lastDismissPly: null })).toBeNull();
    expect(nextTip(none, { ply: 2, lastDismissPly: null })).toBe("note");
  });

  it("never shows a tip on the position where one was just closed", () => {
    expect(nextTip(none, { ply: 2, lastDismissPly: 2 })).toBeNull();
    expect(nextTip(none, { ply: 3, lastDismissPly: 2 })).toBe("note");
  });

  it("never proposes the arrow in the Review (it belongs to the exercises that ask for one)", () => {
    expect(nextTip(new Set<GestureTip>(["note"]), { ply: 5, lastDismissPly: null })).toBeNull();
  });
});
