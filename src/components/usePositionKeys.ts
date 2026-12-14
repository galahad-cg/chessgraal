import { useEffect, type MutableRefObject } from "react";
import { isTypingTarget } from "../lib/keyboard";

export type JumpSteps = { prev: () => void; /** `repeat`: held press or key. */ next: (repeat?: boolean) => void; keysActive: boolean; leaveVariant: (() => void) | null };

/** Global listeners of the Position page: tracking of the pointer and modifiers, Escape, Backspace (leaving a variation), arrows (previous / next move), P (piece ring) and closing the ring on a click elsewhere. */
export function usePositionKeys({ pointer, pressed, jumpStepsRef, isPlaying, setRing, clearSelection }: {
  pointer: MutableRefObject<{ x: number; y: number }>;
  pressed: MutableRefObject<{ alt: boolean; ctrl: boolean }>;
  jumpStepsRef: MutableRefObject<JumpSteps>;
  /** Read at each key: the “exploration” state persists between two mounts of the page. */
  isPlaying: () => boolean;
  setRing: (update: ((current: { x: number; y: number } | null) => { x: number; y: number } | null) | null) => void;
  clearSelection: () => void;
}) {
  useEffect(() => {
    const track = (event: PointerEvent) => { pointer.current = { x: event.clientX, y: event.clientY }; };
    const rememberKeys = (event: PointerEvent) => { pressed.current = { alt: event.altKey, ctrl: event.ctrlKey || event.metaKey }; };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setRing(null); clearSelection(); return; }
      if (event.key === "Backspace" && jumpStepsRef.current.leaveVariant && !isTypingTarget(event) && !document.querySelector("[role='dialog'], [role='alertdialog']")) {
        event.preventDefault();
        jumpStepsRef.current.leaveVariant();
        return;
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && jumpStepsRef.current.keysActive && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !isTypingTarget(event) && !document.querySelector("[role='dialog'], [role='alertdialog']")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") jumpStepsRef.current.prev(); else jumpStepsRef.current.next(event.repeat);
        return;
      }
      if (isPlaying() || event.key.toLowerCase() !== "p" || event.ctrlKey || event.metaKey || event.altKey || event.repeat || isTypingTarget(event)) return;
      setRing((current) => (current ? null : { ...pointer.current }));
    };
    // Click elsewhere than on a ring piece: it closes.
    const dismiss = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const onBoard = target?.closest("#position-board");
      // Ctrl+click on the board places a copy: the ring stays open to chain them.
      if (!target?.closest(".position-ring-piece") && !(onBoard && (event.ctrlKey || event.metaKey))) setRing(null);
      if (!onBoard) clearSelection();
    };
    window.addEventListener("pointermove", track);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("pointerdown", rememberKeys, true);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointermove", track); window.removeEventListener("pointerdown", dismiss); window.removeEventListener("pointerdown", rememberKeys, true); window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable refs and setters; isPlaying reads the session object at each call.
  }, [clearSelection]);
}
