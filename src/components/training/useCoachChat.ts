import { useEffect, useState } from "react";

/** Reference of `.coach-chat`: Galahad sits on the bottom row of the player's bar, next to the board; stacked on a small screen, they have nothing to align. */
export function alignCoachWithBoard(chat: HTMLDivElement) {
  if (typeof ResizeObserver === "undefined") return;
  const align = () => {
    const strip = document.querySelector(".bottom-player")?.getBoundingClientRect();
    const { bottom, left } = chat.getBoundingClientRect();
    // Banner hidden (phone): nothing to align, above all no margin of the bubble's height.
    chat.style.paddingBottom = strip && strip.width > 0 && strip.right <= left ? `${Math.max(0, bottom - strip.bottom)}px` : "";
  };
  const observer = new ResizeObserver(align);
  observer.observe(document.documentElement);
  return () => observer.disconnect();
}

/** The coach falls asleep after 3 to 6 minutes (duration drawn at random) without a new message or interaction; any activity wakes him. */
export function useCoachAsleep(bubbleKey: string, checking: boolean) {
  const [asleep, setAsleep] = useState(false);
  useEffect(() => {
    setAsleep(false);
    if (checking) return;
    const delay = 180_000 + Math.random() * 180_000;
    let lastActivity = Date.now();
    const wake = () => { lastActivity = Date.now(); setAsleep(false); };
    const timer = window.setInterval(() => { if (Date.now() - lastActivity >= delay) setAsleep(true); }, 5_000);
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, wake));
    return () => {
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, wake));
    };
  }, [bubbleKey, checking]);
  return asleep;
}
