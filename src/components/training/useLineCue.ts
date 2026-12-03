import { useEffect, useState } from "react";
import type { LineCue } from "../../lib/hints";
import { subscribeVoice, voiceAvailable, voiceReached, voiceSpeaking } from "../../lib/speech";
import { typingDuration } from "./ExerciseFeedback";

/** The time to look at the last arrow once the sentence is over. */
const CUE_HOLD_MS = 2500;

/** With no news from the voice, we do not wait any longer. */
const VOICE_SILENCE_MS = 10000;

/** Has `text` been said (or written when Galahad does not speak), the time to look at it included? */
export function useSaid(text: string | null, voiced: boolean): boolean {
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const done = () => setSaid(text);
    if (!voiced || !voiceAvailable()) {
      const timer = window.setTimeout(done, typingDuration(text.length) + CUE_HOLD_MS);
      return () => window.clearTimeout(timer);
    }
    let heard = false;
    let hold = 0;
    const silence = window.setTimeout(done, VOICE_SILENCE_MS);
    const follow = () => {
      if (voiceSpeaking()) {
        heard = true;
        window.clearTimeout(silence);
        window.clearTimeout(hold);
        hold = 0;
      } else if (heard && !hold) hold = window.setTimeout(done, CUE_HOLD_MS);
    };
    const unsubscribe = subscribeVoice(follow);
    return () => { unsubscribe(); window.clearTimeout(silence); window.clearTimeout(hold); };
  }, [text, voiced]);
  return text !== null && said === text;
}

/** The moment of `cues` that Galahad is explaining in `text`: it follows his voice, or the bubble's writing when he does not speak. */
export function useLineCue(cues: LineCue[] | undefined, text: string, voiced: boolean): LineCue | null {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    setIndex(null);
    if (!cues?.length) return;
    if (!voiced || !voiceAvailable()) {
      // The text appears all at once: the first cue shows immediately, the following ones keep the reading gap that separates them from the first.
      const start = typingDuration(Math.max(0, text.indexOf(cues[0].say)));
      const timers = cues.map(({ say }, at) => window.setTimeout(() => setIndex(at), Math.max(0, typingDuration(text.indexOf(say)) - start)));
      timers.push(window.setTimeout(() => setIndex(null), Math.max(0, typingDuration(text.length) - start) + CUE_HOLD_MS));
      return () => timers.forEach((timer) => window.clearTimeout(timer));
    }
    let hold = 0;
    let shown = false;
    const follow = () => {
      if (!voiceSpeaking()) {
        if (shown && !hold) hold = window.setTimeout(() => { hold = 0; shown = false; setIndex(null); }, CUE_HOLD_MS);
        return;
      }
      window.clearTimeout(hold);
      hold = 0;
      const reached = cues.map(({ say }) => voiceReached(say)).lastIndexOf(true);
      if (reached < 0) return;
      shown = true;
      setIndex(reached);
    };
    follow();
    const unsubscribe = subscribeVoice(follow);
    return () => { unsubscribe(); window.clearTimeout(hold); };
  }, [cues, text, voiced]);
  return index === null ? null : cues?.[index] ?? null;
}
