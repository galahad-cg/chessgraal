import { useCallback, useEffect, useRef, useState } from "react";

/** Move strip: scroll pause after which the chosen move slides to the centre. */
const STRIP_SETTLE_MS = 160;
/** Minimum gap between two move sounds when scrolling the move strip. */
const STRIP_SOUND_GAP_MS = 45;

/**
 * Move strip: the current move stays centred (internal horizontal scroll only).
 * Scrolling the strip (finger or wheel) chooses the move passing through the centre (like a wheel); the strip is then not
 * forcibly recentred during the gesture; once the strip has stopped, the chosen move slides to the exact centre.
 */
export function useMoveStripScroll({ index, locked, moveCount, goTo, playMoveSound }: {
  index: number;
  /** Scrolling does not choose a move (guessing mode, training in progress). */
  locked: boolean;
  moveCount: number;
  /** `silent`: the sound waits for the strip to stop. */
  goTo: (ply: number, silent?: boolean) => void;
  playMoveSound?: (ply: number) => void;
}) {
  const moveStripRef = useRef<HTMLOListElement | null>(null);
  // The strip exists only once the Review has started: its appearance triggers the centring on the current move.
  const [stripMounted, setStripMounted] = useState(false);
  const setMoveStrip = useCallback((el: HTMLOListElement | null) => { moveStripRef.current = el; setStripMounted(el !== null); }, []);
  const stripScrolledTo = useRef(0);
  const stripPicked = useRef(false);
  const stripSettle = useRef(0);
  const stripSoundAt = useRef(0);
  const stripMutedPly = useRef<number | null>(null);

  function handleStripScroll() {
    const strip = moveStripRef.current;
    if (!strip || locked || Math.abs(strip.scrollLeft - stripScrolledTo.current) < 1) return;
    window.clearTimeout(stripSettle.current);
    stripSettle.current = window.setTimeout(() => {
      if (stripMutedPly.current !== null) {
        playMoveSound?.(stripMutedPly.current);
        stripMutedPly.current = null;
        stripSoundAt.current = performance.now();
      }
      const selected = strip.querySelector<HTMLElement>("button.selected");
      if (!selected) return;
      const box = strip.getBoundingClientRect();
      const cell = selected.getBoundingClientRect();
      const target = strip.scrollLeft + cell.left + cell.width / 2 - (box.left + box.width / 2);
      if (Math.abs(target - strip.scrollLeft) >= 1) strip.scrollTo({ left: target, behavior: "smooth" });
    }, STRIP_SETTLE_MS);
    const box = strip.getBoundingClientRect();
    const center = box.left + box.width / 2;
    let picked = -1;
    let distance = Infinity;
    strip.querySelectorAll<HTMLElement>("button[data-ply]").forEach((button) => {
      const cell = button.getBoundingClientRect();
      const gap = Math.abs(cell.left + cell.width / 2 - center);
      if (gap < distance) { distance = gap; picked = Number(button.dataset.ply); }
    });
    if (picked < 0 || picked === index) return;
    stripPicked.current = true;
    // One sound per move passing through the centre, but no more than one per STRIP_SOUND_GAP_MS: lively scrolling does not crackle.
    // The move passed in silence sounds when the strip stops, if it stayed at the centre.
    const now = performance.now();
    const audible = now - stripSoundAt.current >= STRIP_SOUND_GAP_MS;
    if (audible) stripSoundAt.current = now;
    stripMutedPly.current = audible ? null : picked;
    goTo(picked, !audible);
  }

  useEffect(() => {
    const strip = moveStripRef.current;
    if (stripPicked.current) {
      stripPicked.current = false;
      return;
    }
    if (!strip || strip.clientWidth === 0) return;
    const selected = strip.querySelector<HTMLElement>("button.selected");
    if (!selected) strip.scrollLeft = 0;
    else {
      const box = strip.getBoundingClientRect();
      const cell = selected.getBoundingClientRect();
      strip.scrollLeft += cell.left + cell.width / 2 - (box.left + box.width / 2);
    }
    stripScrolledTo.current = strip.scrollLeft;
  }, [index, locked, stripMounted, moveCount]);

  // Direct arrival on a move (URL) or strip that becomes visible / changes size afterwards: with no measurement possible earlier,
  // the strip stayed at the start (move 1 at the centre); it is recentred as soon as it has a width.
  useEffect(() => {
    const strip = moveStripRef.current;
    if (!strip || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (strip.clientWidth === 0) return;
      const selected = strip.querySelector<HTMLElement>("button.selected");
      if (!selected) return;
      const box = strip.getBoundingClientRect();
      const cell = selected.getBoundingClientRect();
      const shift = cell.left + cell.width / 2 - (box.left + box.width / 2);
      if (Math.abs(shift) < 1) return;
      strip.scrollLeft += shift;
      stripScrolledTo.current = strip.scrollLeft;
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [stripMounted]);

  return { setMoveStrip, handleStripScroll };
}
