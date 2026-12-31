import { useEffect, useRef, useState } from "react";
import { loadPuzzles } from "../lib/puzzles";
import { savingData } from "../lib/dataSaver";
import type { AppTab } from "../components/AppNavigation";

/**
 * Deferred mounting of the training center: returns `true` once it can be mounted, and loads the problem bank when idle.
 * `preload` downloads its code: mounted in advance only once it is there, so that a failed download never takes the current screen down.
 */
export function useTrainingMount(activeTab: AppTab, preload: () => Promise<unknown>): boolean {
  const preloadRef = useRef(preload);
  // The first render of Training computes all the statistics (heavy with a large library): the loading message
  // is displayed first, the training center is mounted on the next turn instead of freezing the screen on the previous tab.
  const [trainingVisited, setTrainingVisited] = useState(false);
  // On phone, the loading stays frozen during this mount (the main thread is blocked): the training center is therefore mounted
  // in advance, hidden, very shortly after launch (the steps yield to a pending press). The loading is then only used if we go there before.
  useEffect(() => {
    if (trainingVisited) return;
    let cancelled = false;
    let timer = 0;
    const mount = () => { if (!cancelled) setTrainingVisited(true); };
    if (activeTab === "training") {
      // Two full frames before mounting: on phone, a simple 30 ms delay fires before the loading has been painted.
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (!cancelled) timer = window.setTimeout(mount, 60);
      }));
    } else if (!savingData()) {
      // (Slow link or data saver: no mounting in advance, which would download the training and its data; it mounts when the tab opens.)
      // The openings table loads in TrainingCenter, which alone waits for its step 4: steps 1 to 3 go without it.
      timer = window.setTimeout(() => { preloadRef.current().then(mount, () => undefined); }, 300);
    }
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, trainingVisited]);
  // Problem bank (424 KB of JSON): loaded when idle once the training is mounted, so that the workshop opens without waiting.
  useEffect(() => {
    if (!trainingVisited) return;
    let idle = 0;
    let timer = 0;
    const warm = () => { loadPuzzles().catch(() => undefined); };
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(warm, { timeout: 15000 });
    else timer = window.setTimeout(warm, 3000);
    return () => {
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [trainingVisited]);
  return trainingVisited;
}
