import { cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { useScreenOnWhileVisible } from "../hooks/useScreenOnWhileVisible";

function Board() {
  const ref = useRef<HTMLDivElement>(null);
  useScreenOnWhileVisible(ref);
  return <div ref={ref} />;
}

describe("useScreenOnWhileVisible", () => {
  let notify: (visible: boolean) => void;
  const request = vi.fn();
  const release = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    request.mockReset().mockImplementation(() => Promise.resolve({ released: false, release }));
    release.mockClear();
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) { notify = (visible) => callback([{ isIntersecting: visible }]); }
      observe() {}
      disconnect() {}
    });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, "wakeLock"); });

  it("demande l'écran allumé quand le plateau est affiché et le rend quand il est masqué", async () => {
    render(<Board />);
    expect(request).not.toHaveBeenCalled();
    notify(true);
    expect(request).toHaveBeenCalledWith("screen");
    await Promise.resolve();
    notify(false);
    await Promise.resolve();
    expect(release).toHaveBeenCalled();
  });

  it("rend le verrou quand le plateau disparaît", async () => {
    const view = render(<Board />);
    notify(true);
    await Promise.resolve();
    view.unmount();
    await Promise.resolve();
    expect(release).toHaveBeenCalled();
  });
});
