import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import InspectorTabs from "../components/InspectorTabs";

afterEach(cleanup);

const TABS = [{ id: "a", label: "A" }, { id: "b", label: "B", disabled: true }, { id: "c", label: "C" }];

function Row({ start }: { start: string | null }) {
  const [value, setValue] = useState(start);
  return <InspectorTabs label="Tabs" tabs={TABS} value={value} onChange={setValue} />;
}

const selected = () => screen.getAllByRole("tab").filter((tab) => tab.getAttribute("aria-selected") === "true").map((tab) => tab.textContent);

it("walks along the row with the arrows, past a disabled tab, and keeps them from the board", () => {
  const board = vi.fn();
  window.addEventListener("keydown", board);
  render(<Row start="a" />);
  for (const [key, name] of [["ArrowRight", "C"], ["ArrowRight", "A"], ["ArrowLeft", "C"], ["Home", "A"], ["End", "C"]]) {
    fireEvent.keyDown(document.activeElement?.role === "tab" ? document.activeElement : screen.getByRole("tab", { name: "A" }), { key });
    expect(selected()).toEqual([name]);
    expect(document.activeElement?.textContent).toBe(name);
  }
  expect(board).not.toHaveBeenCalled();
  window.removeEventListener("keydown", board);
});

it("has one stop for the Tab key, on the open tab or the first usable one", () => {
  const { unmount } = render(<Row start="c" />);
  const stops = () => screen.getAllByRole("tab").filter((tab) => tab.tabIndex === 0).map((tab) => tab.textContent);
  expect(stops()).toEqual(["C"]);
  unmount();
  render(<Row start={null} />);
  expect(stops()).toEqual(["A"]);
});
