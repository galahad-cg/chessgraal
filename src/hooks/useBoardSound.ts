import { useCallback, useEffect, useRef, useState } from "react";
import { L } from "../lib/hints/core";
import { needsWarmStream, playBoardSoundOn, startWarmStream, type BoardSoundKind } from "../lib/boardSound";

/**
 * Board sounds played on a reused AudioContext. `force` plays even if sounds are disabled
 * (test sound when the setting is turned on). Failures are reported in `boardSoundError`.
 */
export function useBoardSound(enabled: boolean, volume: number) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const warmStopRef = useRef<(() => void) | null>(null);
  const [boardSoundError, setBoardSoundError] = useState("");

  // Firefox: keep the output awake while the page is visible (see needsWarmStream), and let it sleep when hidden.
  const stopWarm = useCallback(() => { warmStopRef.current?.(); warmStopRef.current = null; }, []);
  const startWarm = useCallback((context: AudioContext) => {
    if (warmStopRef.current || !needsWarmStream() || document.visibilityState !== "visible") return;
    try { warmStopRef.current = startWarmStream(context); } catch { /* the sound still plays, only the first one after a pause may be lost */ }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      const context = audioContextRef.current;
      if (document.visibilityState !== "visible") stopWarm();
      else if (context && context.state !== "closed") startWarm(context);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopWarm();
      const context = audioContextRef.current;
      if (context && context.state !== "closed") void context.close().catch(() => {});
    };
  }, [startWarm, stopWarm]);

  const playBoardSound = useCallback((kind: BoardSoundKind = "move", force = false) => {
    if ((!enabled && !force) || typeof window === "undefined") return;
    try {
      const AudioContextCtor = window.AudioContext;
      if (!AudioContextCtor) {
        setBoardSoundError(L("Les sons ne sont pas pris en charge par ce navigateur.", "This browser does not support sounds."));
        return;
      }
      let context = audioContextRef.current;
      if (!context || context.state === "closed") {
        stopWarm();
        context = new AudioContextCtor();
        audioContextRef.current = context;
      }
      const activeContext = context;
      void (async () => {
        try {
          if (activeContext.state !== "running") await activeContext.resume();
          if (activeContext.state !== "running") {
            throw new Error(L("Le contexte audio n'a pas pu démarrer.", "The audio context could not start."));
          }
          await playBoardSoundOn(activeContext, kind, volume);
          startWarm(activeContext);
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
  }, [enabled, volume, startWarm, stopWarm]);

  // Sounds turned off: nothing keeps running.
  useEffect(() => { if (!enabled) stopWarm(); }, [enabled, stopWarm]);

  const clearBoardSoundError = useCallback(() => setBoardSoundError(""), []);

  return { playBoardSound, boardSoundError, clearBoardSoundError };
}
