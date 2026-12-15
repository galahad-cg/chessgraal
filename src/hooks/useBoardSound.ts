import { useCallback, useEffect, useId, useState } from "react";
import { L } from "../lib/hints/core";
import { needsWarmStream, playBoardSoundOn, startWarmStream, type BoardSoundKind } from "../lib/boardSound";

/**
 * One AudioContext for the whole app, shared by every screen that plays board sounds.
 * A context of its own per screen was created lazily, often outside a user gesture (engine reply, timer):
 * the browser then keeps it suspended, and the sound is dropped. The shared one is created and resumed by the
 * first gesture of the page (and woken again by the next one if the browser suspends it), so a sound that
 * is triggered later by a timer finds it running.
 */
let sharedContext: AudioContext | null = null;
let stopWarm: (() => void) | null = null;
/** Hooks that currently have sounds turned on. */
const activeHooks = new Set<string>();
let unlockInstalled = false;

/** Firefox: keep the output awake while the page is visible (see needsWarmStream). */
function startWarm(context: AudioContext) {
  if (stopWarm || !needsWarmStream() || document.visibilityState !== "visible" || activeHooks.size === 0) return;
  try { stopWarm = startWarmStream(context); } catch { /* the sound still plays, only the first one after a pause may be lost */ }
}
function endWarm() { stopWarm?.(); stopWarm = null; }

function getContext(): AudioContext | null {
  const Ctor = typeof window === "undefined" ? undefined : window.AudioContext;
  if (!Ctor) return null;
  if (!sharedContext || sharedContext.state === "closed") {
    endWarm();
    sharedContext = new Ctor();
    // Suspended behind our back (browser policy, device change, tab sleep): the next gesture wakes it.
    sharedContext.addEventListener("statechange", () => { if (sharedContext?.state === "running") startWarm(sharedContext); else endWarm(); });
  }
  return sharedContext;
}

/** Called on every user gesture: creates the context inside the gesture and resumes it if it is not running. */
function unlock() {
  if (activeHooks.size === 0) return;
  const context = getContext();
  if (context && context.state !== "running") void context.resume().catch(() => {});
}

function installUnlock() {
  if (unlockInstalled || typeof document === "undefined") return;
  unlockInstalled = true;
  for (const type of ["pointerdown", "pointerup", "touchend", "mousedown", "keydown", "click"]) document.addEventListener(type, unlock, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") endWarm();
    else if (sharedContext && sharedContext.state === "running") startWarm(sharedContext);
  });
}

/** Resumes the context and gives up after a moment: a resume that never answers must not freeze the sound for good. */
async function runningContext(context: AudioContext): Promise<boolean> {
  const isRunning = () => context.state === "running";
  if (isRunning()) return true;
  await Promise.race([context.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 400))]);
  return isRunning();
}

/**
 * Board sounds played on the shared AudioContext. `force` plays even if sounds are disabled
 * (test sound when the setting is turned on). Failures are reported in `boardSoundError`.
 */
export function useBoardSound(enabled: boolean, volume: number) {
  const id = useId();
  const [boardSoundError, setBoardSoundError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    activeHooks.add(id);
    installUnlock();
    return () => {
      activeHooks.delete(id);
      if (activeHooks.size === 0) endWarm();
    };
  }, [enabled, id]);

  const playBoardSound = useCallback((kind: BoardSoundKind = "move", force = false) => {
    if ((!enabled && !force) || typeof window === "undefined") return;
    try {
      const context = getContext();
      if (!context) {
        setBoardSoundError(L("Les sons ne sont pas pris en charge par ce navigateur.", "This browser does not support sounds."));
        return;
      }
      void (async () => {
        try {
          if (!(await runningContext(context))) {
            throw new Error(L("Le contexte audio n'a pas pu démarrer.", "The audio context could not start."));
          }
          await playBoardSoundOn(context, kind, volume);
          if (activeHooks.size > 0) startWarm(context);
          setBoardSoundError("");
        } catch (error) {
          console.warn("Cannot play the board sound.", error);
          setBoardSoundError(L("Le son est bloqué par le navigateur ou le système.", "Sound is blocked by the browser or the system."));
        }
      })();
    } catch (error) {
      console.warn("Cannot start the board sound.", error);
      setBoardSoundError(L("Impossible d’initialiser le son du plateau.", "Cannot start the board sound."));
    }
  }, [enabled, volume]);

  const clearBoardSoundError = useCallback(() => setBoardSoundError(""), []);

  return { playBoardSound, boardSoundError, clearBoardSoundError };
}
