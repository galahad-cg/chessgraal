import { describe, expect, it, vi } from "vitest";
import { quietTouchPrevent } from "../lib/quietTouchPrevent";

describe("quietTouchPrevent", () => {
  it("n'annule pas un événement tactile non annulable, mais laisse annuler les autres", () => {
    quietTouchPrevent();
    quietTouchPrevent();
    const fixed = new Event("touchend", { cancelable: false });
    const cancelable = new Event("touchend", { cancelable: true });
    const click = new Event("click", { cancelable: true });
    fixed.preventDefault();
    cancelable.preventDefault();
    click.preventDefault();
    expect(fixed.defaultPrevented).toBe(false);
    expect(cancelable.defaultPrevented).toBe(true);
    expect(click.defaultPrevented).toBe(true);
    expect(vi.isMockFunction(Event.prototype.preventDefault)).toBe(false);
  });
});
