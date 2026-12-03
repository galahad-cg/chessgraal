import { act, renderHook } from "@testing-library/react";
import { typingDuration } from "../components/training/ExerciseFeedback";
import { useLineCue } from "../components/training/useLineCue";
import type { LineCue } from "../lib/hints";

const text = "Ton pion en d5 est un appât : s’il le prend, Nd4 ouvre la colonne e et ta tour cloue sa dame sur son roi.";
const cues: LineCue[] = [
  { fen: "a", uci: "e7d5", kind: "capture", say: "s’il le prend" },
  { fen: "b", uci: "e2d4", kind: "move", say: "Nd4" },
  { fen: "c", uci: "e1e8", kind: "pin", say: "cloue sa dame" },
];

describe("useLineCue", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("suit l'écriture de la bulle quand Galahad ne parle pas, puis rend le plateau", () => {
    const { result } = renderHook(() => useLineCue(cues, text, false));
    expect(result.current).toBeNull();
    // The text is already displayed: the first cue does not wait.
    act(() => { vi.advanceTimersByTime(0); });
    expect(result.current?.uci).toBe("e7d5");
    act(() => { vi.advanceTimersByTime(typingDuration(text.indexOf("Nd4")) - typingDuration(text.indexOf("s’il le prend"))); });
    expect(result.current?.uci).toBe("e2d4");
    act(() => { vi.advanceTimersByTime(typingDuration(text.length)); });
    expect(result.current?.uci).toBe("e1e8");
    act(() => { vi.advanceTimersByTime(3000); });
    expect(result.current).toBeNull();
  });

  it("ne montre rien sans repère", () => {
    const { result } = renderHook(() => useLineCue(undefined, text, false));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(result.current).toBeNull();
  });
});
