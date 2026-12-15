/**
 * Whether Stockfish is working for what the user is looking at (arrows, verdicts, a line being read): Galahad's ring turns while
 * it is, and rests once the verdict is final. Work done in the background (series analysis, computing ahead) does not count.
 */
/** Work shorter than this is not worth a movement. */
export const BUSY_AFTER_MS = 150;
/** Back-to-back computations (arrows, then the mate check) must not make the ring stutter. */
export const IDLE_AFTER_MS = 400;

let running = 0;
let busy = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function publish(next: boolean): void {
  if (busy === next) return;
  busy = next;
  listeners.forEach((listener) => listener());
}

function settle(): void {
  clearTimeout(timer);
  if (running > 0 && !busy) timer = setTimeout(() => publish(running > 0), BUSY_AFTER_MS);
  else if (running === 0 && busy) timer = setTimeout(() => publish(running > 0), IDLE_AFTER_MS);
}

/** Counts `work` as long as it runs, whether it ends, fails or is cancelled. */
export function trackEngineWork<T>(work: Promise<T>): Promise<T> {
  running += 1;
  settle();
  const done = () => { running -= 1; settle(); };
  work.then(done, done);
  return work;
}

export const isEngineBusy = (): boolean => busy;

export function subscribeEngineActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
