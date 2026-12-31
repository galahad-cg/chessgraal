import { describe, expect, it } from "vitest";
import { ENDGAME_FAMILIES } from "../lib/endgames";
import { sessionDrawing } from "../components/training/drawings";
import { WEAKNESS_META } from "../lib/diagnosticWeaknesses";
import { TACTIC_THEMES } from "../lib/tacticThemes";

describe("Drawing of a paused session", () => {
  it("is the one of its theme or weak point, none for another name", () => {
    for (const { id, label } of TACTIC_THEMES) expect(sessionDrawing(label)).toBe(id);
    expect(sessionDrawing(WEAKNESS_META.opening.title)).toBe("opening");
    for (const { id, label } of ENDGAME_FAMILIES) expect(sessionDrawing(label)).toBe(id);
    expect(sessionDrawing("Autre chose")).toBeNull();
  });
});
