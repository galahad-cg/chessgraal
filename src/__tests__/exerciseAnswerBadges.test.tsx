import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ExerciseActions from "../components/training/ExerciseActions";

const noop = () => {};
const base = {
  containerRef: null,
  mobile: true,
  line: null,
  exploring: false,
  explore: { view: 0, length: 0, go: noop, previous: noop, next: noop },
  checking: false,
  asksQuestion: false,
  hintLevel: 0 as const,
  showSolution: false,
  wrong: null,
  finished: false,
  solved: false,
  inMateSequence: false,
  autoAdvance: false,
  onHint: noop,
  onRestart: noop,
  onUndoWrong: noop,
  onConclude: noop,
  onContinue: noop,
  onClose: noop,
};

const html = (answers: Parameters<typeof ExerciseActions>[0]["answers"]) => renderToStaticMarkup(<ExerciseActions {...base} answers={answers} />);

describe("lettres des boutons de réponse", () => {
  it("n'affiche que la lettre quand l'échiquier montre la réponse", () => {
    const markup = html([{ key: "A", label: "Txd7", onClick: noop, onHover: noop }]);
    expect(markup).toContain('class="answer-key"');
    expect(markup).not.toContain("Txd7");
  });
  it("affiche « ? » pour l'autre réponse, sans la nommer", () => {
    const markup = html([{ key: "D", keyLabel: "?", label: "Un autre coup", onClick: noop }]);
    expect(markup).toContain('aria-label="Autre réponse"');
    expect(markup).toContain(">?</span>");
    expect(markup).not.toContain("Un autre coup");
  });
  it("retire la lettre d'une réponse écrite (question de thème)", () => {
    const markup = html([{ key: "A", label: "Fourchette", text: true, onClick: noop }]);
    expect(markup).not.toContain("answer-key");
    expect(markup).toContain("Fourchette");
  });
});
