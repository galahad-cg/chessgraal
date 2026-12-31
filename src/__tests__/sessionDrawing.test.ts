import { describe, expect, it } from "vitest";
import { sessionDrawing } from "../components/training/drawings";
import { WEAKNESS_META } from "../lib/diagnosticWeaknesses";
import { TACTIC_THEMES } from "../lib/tacticThemes";

describe("Drawing of a paused session", () => {
  it("is the one of its theme or weak point, none for another name", () => {
    for (const { id, label } of TACTIC_THEMES) expect(sessionDrawing(label)).toBe(id);
    expect(sessionDrawing(WEAKNESS_META.opening.title)).toBe("opening");
    expect(sessionDrawing("Finales de tours")).toBeNull();
  });
});
