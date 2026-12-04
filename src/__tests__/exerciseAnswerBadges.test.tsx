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
  it("garde la lettre sur une réponse écrite accompagnée d'une flèche (« Que répond l'adversaire ? »)", () => {
    const markup = html([{ key: "A", label: "Txd7", text: true, icon: <svg />, onClick: noop, onHover: noop }]);
    expect(markup).toContain('class="answer-key"');
    expect(markup).toContain("Txd7");
  });
  it("retire la lettre d'une réponse écrite seule (question de thème)", () => {
    const markup = html([{ key: "A", label: "Fourchette", text: true, bare: true, icon: null, onClick: noop }]);
    expect(markup).not.toContain("answer-key");
    expect(markup).toContain("Fourchette");
  });
});
