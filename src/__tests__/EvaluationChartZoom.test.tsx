import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import EvaluationChart from "../components/review/EvaluationChart";

const scores = Array.from({ length: 61 }, (_, ply) => (ply % 2 === 0 ? 30 : -30));

// jsdom measures nothing: the chart is 720 px wide (1 screen px = 1 plot unit).
function setup(onSelect = vi.fn()) {
  const view = render(<EvaluationChart scores={scores} index={0} onSelect={onSelect} />);
  const svg = view.container.querySelector("svg") as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 180, right: 720, bottom: 180, x: 0, y: 0, toJSON: () => ({}) });
  return { svg, onSelect };
}
const pointer = (type: string, target: Element, pointerId: number, clientX: number) => {
  const event = createEvent[type as "pointerDown"](target, { clientX, clientY: 90 });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  fireEvent(target, event);
};
const dots = (svg: Element) => svg.querySelectorAll("circle").length;

afterEach(cleanup);

describe("EvaluationChart — zoom", () => {
  it("pincement à deux doigts : zoome, ne garde que les pastilles visibles et propose la vue complète", () => {
    const { svg, onSelect } = setup();
    expect(dots(svg)).toBe(61);
    pointer("pointerDown", svg, 1, 300);
    pointer("pointerDown", svg, 2, 400);
    pointer("pointerMove", svg, 2, 600);
    expect(screen.getByText(/Zoom ×/)).toBeTruthy();
    expect(dots(svg)).toBeLessThan(61);
    pointer("pointerUp", svg, 2, 600);
    pointer("pointerUp", svg, 1, 300);
    // The finger lifting after the gesture does not aim at a badge.
    fireEvent.click(svg.querySelector("circle")!);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Vue complète"));
    expect(dots(svg)).toBe(61);
    expect(screen.queryByText(/Zoom ×/)).toBeNull();
  });

  it("Ctrl + molette zoome, la molette seule laisse la page défiler", () => {
    const { svg } = setup();
    const plain = createEvent.wheel(svg, { deltaY: -100 });
    fireEvent(svg, plain);
    expect(plain.defaultPrevented).toBe(false);
    expect(screen.queryByText(/Zoom ×/)).toBeNull();
    const ctrl = createEvent.wheel(svg, { deltaY: -100, ctrlKey: true, clientX: 360 });
    fireEvent(svg, ctrl);
    expect(ctrl.defaultPrevented).toBe(true);
    expect(screen.getByText(/Zoom ×/)).toBeTruthy();
  });

  it("zoomé, la molette seule fait défiler la courbe", () => {
    const { svg } = setup();
    fireEvent(svg, createEvent.wheel(svg, { deltaY: -300, ctrlKey: true, clientX: 360 }));
    const before = svg.querySelector("circle")!.getAttribute("aria-label");
    const scroll = createEvent.wheel(svg, { deltaY: 200 });
    fireEvent(svg, scroll);
    expect(scroll.defaultPrevented).toBe(true);
    expect(svg.querySelector("circle")!.getAttribute("aria-label")).not.toBe(before);
  });

  it("un appui sur une pastille sélectionne toujours la position", () => {
    const { svg, onSelect } = setup();
    fireEvent.click(svg.querySelectorAll("circle")[7]);
    expect(onSelect).toHaveBeenCalledWith(7);
  });

  it("un appui à côté d'une pastille va au demi-coup le plus proche, même zoomé", () => {
    const { svg, onSelect } = setup();
    fireEvent.click(svg, { clientX: 132 });
    expect(onSelect).toHaveBeenLastCalledWith(10);
    fireEvent(svg, Object.assign(createEvent.wheel(svg, { deltaY: -300, ctrlKey: true, clientX: 360 })));
    expect(screen.getByText(/Zoom ×/)).toBeTruthy();
    fireEvent.click(svg, { clientX: 360 });
    const ply = onSelect.mock.calls.at(-1)![0];
    expect(Math.abs(ply - 30)).toBeLessThanOrEqual(1);
  });
});

describe("EvaluationChart — glissement différé (accueil mobile)", () => {
  it("le doigt déplace seulement un curseur ; le coup visé s'ouvre au relâchement", () => {
    const onSelect = vi.fn();
    const onAim = vi.fn();
    const view = render(<EvaluationChart scores={scores} index={0} onSelect={onSelect} deferSelect onAim={onAim} renderPreview={(ply) => <i data-testid="apercu">{ply}</i>} />);
    const svg = view.container.querySelector("svg") as SVGSVGElement;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 180, right: 720, bottom: 180, x: 0, y: 0, toJSON: () => ({}) });
    pointer("pointerDown", svg, 1, 12);
    pointer("pointerMove", svg, 1, 128);
    pointer("pointerMove", svg, 1, 244);
    expect(onSelect).not.toHaveBeenCalled();
    // The targeted move (half-move 20, evaluation +30 cp) is announced with its evaluation; without moves provided, only the evaluation follows.
    expect(svg.querySelector(".chart-scrub-label")?.textContent).toContain("+0.30");
    expect(screen.getByTestId("apercu").textContent).toBe("20");
    pointer("pointerUp", svg, 1, 244);
    // Releasing opens nothing: the aim stays displayed, the move becomes the current move.
    expect(onAim.mock.calls).toEqual([[20]]);
    expect(onSelect).not.toHaveBeenCalled();
    expect(svg.querySelector(".chart-scrub-label")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ouvrir ce coup/ }));
    expect(onSelect.mock.calls).toEqual([[20]]);
    // The displayed move changes elsewhere: the aim disappears.
    view.rerender(<EvaluationChart scores={scores} index={5} onSelect={onSelect} deferSelect onAim={onAim} renderPreview={(ply) => <i data-testid="apercu">{ply}</i>} />);
    expect(screen.queryByTestId("apercu")).toBeNull();
  });

  it("un appui en dehors de l'aperçu (ou Échap) le referme ; un appui dessus ou sur la courbe le garde", () => {
    const aim = () => {
      const view = render(<EvaluationChart scores={scores} index={0} onSelect={vi.fn()} deferSelect onAim={vi.fn()} renderPreview={(ply) => <i data-testid="apercu">{ply}</i>} />);
      const svg = view.container.querySelector("svg") as SVGSVGElement;
      svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 180, right: 720, bottom: 180, x: 0, y: 0, toJSON: () => ({}) });
      pointer("pointerDown", svg, 1, 12);
      pointer("pointerMove", svg, 1, 244);
      pointer("pointerUp", svg, 1, 244);
      return svg;
    };
    const svg = aim();
    fireEvent.pointerDown(screen.getByTestId("apercu"));
    fireEvent.pointerDown(svg);
    expect(screen.queryByTestId("apercu")).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId("apercu")).toBeNull();
    cleanup();
    aim();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("apercu")).toBeNull();
  });
});

describe("EvaluationChart — clic glissé", () => {
  it("courbe entière : glisser fait défiler les coups, sans sélection en double ni clic parasite à la fin", () => {
    const { svg, onSelect } = setup();
    pointer("pointerDown", svg, 1, 12);
    pointer("pointerMove", svg, 1, 14); // below the threshold: simple tap
    expect(onSelect).not.toHaveBeenCalled();
    pointer("pointerMove", svg, 1, 128); // 12 + 10 × 11,6
    pointer("pointerMove", svg, 1, 129); // same half-move: no repetition
    pointer("pointerMove", svg, 1, 244);
    expect(onSelect.mock.calls.map(([ply]) => ply)).toEqual([10, 20]);
    pointer("pointerMove", svg, 1, 5000); // outside the curve: bounded to the last half-move
    expect(onSelect).toHaveBeenLastCalledWith(60);
    pointer("pointerUp", svg, 1, 5000);
    fireEvent.click(svg, { clientX: 5000 });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it("zoomé, glisser déplace la courbe au lieu de faire défiler les coups", () => {
    const { svg, onSelect } = setup();
    pointer("pointerDown", svg, 1, 300);
    pointer("pointerDown", svg, 2, 400);
    pointer("pointerMove", svg, 2, 600);
    pointer("pointerUp", svg, 2, 600);
    pointer("pointerUp", svg, 1, 300);
    pointer("pointerDown", svg, 1, 300);
    pointer("pointerMove", svg, 1, 200);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
