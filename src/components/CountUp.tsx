import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../lib/mobile";

const DURATION_MS = 900;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function animationsAllowed() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && typeof window.requestAnimationFrame === "function" && !prefersReducedMotion();
}

/** Number that counts from 0 up to its value (same pace as the gauges). When animation is impossible or unwanted, shows the final value directly. */
export default function CountUp({ value, decimals = 1, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const [shown, setShown] = useState(() => (animationsAllowed() ? 0 : value));
  useEffect(() => {
    if (!animationsAllowed()) { setShown(value); return; }
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      setShown(value * easeOut(progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const text = `${value.toFixed(decimals)}${suffix}`;
  return <span aria-label={text}><span aria-hidden="true">{shown.toFixed(decimals)}{suffix}</span></span>;
}
