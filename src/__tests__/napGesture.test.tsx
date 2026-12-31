import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { CoachBubble } from "../components/training/ExerciseFeedback";
import { NAP_HOLD_MS } from "../components/training/useNapGesture";

const setup = () => {
  const onToggle = vi.fn();
  const { container } = render(<CoachBubble avatarAction={{ label: "Voir", state: "play", onToggle }}>Salut</CoachBubble>);
  return { onToggle, avatar: container.querySelector(".coach-avatar")!, asleep: () => !!container.querySelector(".coach-message.asleep") };
};
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const click = (avatar: Element, detail: number) => { fireEvent.pointerDown(avatar, { pointerType: "mouse" }); fireEvent.pointerUp(avatar, { pointerType: "mouse" }); fireEvent.click(avatar, { detail }); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

test("a finger held two seconds puts him to sleep, without starting the variation on release", () => {
  const { avatar, asleep, onToggle } = setup();
  fireEvent.pointerDown(avatar, { pointerType: "touch" });
  wait(NAP_HOLD_MS - 50);
  expect(asleep()).toBe(false);
  wait(50);
  expect(asleep()).toBe(true);
  fireEvent.pointerUp(avatar, { pointerType: "touch" });
  fireEvent.click(avatar, { detail: 1 });
  expect(asleep()).toBe(true);
  expect(onToggle).not.toHaveBeenCalled();
});

test("a finger that lifts or slides too early does nothing, nor do quick taps", () => {
  const { avatar, asleep, onToggle } = setup();
  fireEvent.pointerDown(avatar, { pointerType: "touch", clientX: 0, clientY: 0 });
  fireEvent.pointerMove(avatar, { pointerType: "touch", clientX: 0, clientY: 40 });
  wait(NAP_HOLD_MS * 2);
  expect(asleep()).toBe(false);
  for (let detail = 1; detail <= 5; detail += 1) {
    fireEvent.pointerDown(avatar, { pointerType: "touch" });
    fireEvent.pointerUp(avatar, { pointerType: "touch" });
    fireEvent.click(avatar, { detail });
  }
  wait(NAP_HOLD_MS * 2);
  expect(asleep()).toBe(false);
  expect(onToggle).toHaveBeenCalledTimes(5);
});

test("a triple click with the mouse puts him to sleep, a held button does not, the next press wakes him", () => {
  const { avatar, asleep, onToggle } = setup();
  fireEvent.pointerDown(avatar, { pointerType: "mouse" });
  wait(NAP_HOLD_MS * 2);
  expect(asleep()).toBe(false);
  click(avatar, 1);
  click(avatar, 2);
  expect(asleep()).toBe(false);
  click(avatar, 3);
  expect(asleep()).toBe(true);
  expect(onToggle).toHaveBeenCalledTimes(2);
  fireEvent.pointerDown(document.body);
  expect(asleep()).toBe(false);
});
