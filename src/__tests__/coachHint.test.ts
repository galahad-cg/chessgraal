import { beforeEach, describe, expect, it } from "vitest";
import { avatarHintSeen, forgetAvatarHint, markAvatarHintSeen } from "../lib/coachHint";

describe("coachHint", () => {
  beforeEach(() => localStorage.clear());

  it("n'est pas vue au départ, puis l'est une fois marquée", () => {
    expect(avatarHintSeen()).toBe(false);
    markAvatarHintSeen();
    expect(avatarHintSeen()).toBe(true);
  });

  it("forgetAvatarHint la réarme", () => {
    markAvatarHintSeen();
    forgetAvatarHint();
    expect(avatarHintSeen()).toBe(false);
  });
});
