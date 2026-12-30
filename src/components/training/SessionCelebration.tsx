import type { CSSProperties } from "react";
import CountUp from "../CountUp";
import { L } from "../../lib/hints/core";
import type { MedalId } from "../../lib/themeRatings";
import WeekCup from "./WeekCup";

const CONFETTI_COLORS = ["var(--c-acc)", "var(--cls-brilliant)", "var(--cls-great)", "var(--cls-best)", "#f4c542", "#ff7a90"];
/** Deterministic rain (no randomness at render): position, delay, duration and drift vary from one piece to another. */
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 53) % 90) / 100,
  duration: 1.8 + ((i * 29) % 14) / 10,
  drift: ((i * 41) % 60) - 30,
  spin: 180 + ((i * 67) % 540),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

const RADIUS = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** `after`: seconds before the first piece falls. */
export function Confetti({ after = 0 }: { after?: number }) {
  return <div className="session-confetti" aria-hidden="true">
    {CONFETTI.map((piece, i) => (
      <span
        key={i}
        style={{ left: `${piece.left}%`, background: piece.color, animationDelay: `${after + piece.delay}s`, animationDuration: `${piece.duration}s`, "--drift": `${piece.drift}px`, "--spin": `${piece.spin}deg` } as CSSProperties}
      />
    ))}
  </div>;
}

/** The week's cup just won, in large, under the same confetti. The first one, bare, gets sweets dropped into its bowl instead. */
export function CupCelebration({ cup }: { cup: MedalId }) {
  return <div className="session-celebration cup-celebration">{cup !== "plastic" && <Confetti />}<WeekCup cup={cup} won engraved /></div>;
}

/** End of session: circular success gauge that fills, and confetti rain as soon as at least one answer was accepted. */
export default function SessionCelebration({ attempts, successes }: { attempts: number; successes: number }) {
  const ratio = attempts > 0 ? Math.min(1, successes / attempts) : 0;
  const percent = Math.round(ratio * 100);
  return (
    <div className="session-celebration">
      {successes > 0 && <Confetti />}
      <div className="session-gauge" role="img" aria-label={L(`Réussite : ${percent} %`, `Success: ${percent}%`)}>
        <svg viewBox="0 0 80 80" width="88" height="88" aria-hidden="true">
          <circle className="session-gauge-track" cx="40" cy="40" r={RADIUS} />
          <circle
            className="session-gauge-fill"
            cx="40"
            cy="40"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
            style={{ "--gauge-offset": CIRCUMFERENCE * (1 - ratio) } as CSSProperties}
          />
        </svg>
        <span className="session-gauge-value"><CountUp value={percent} decimals={0} /><small>{L(" %", "%")}</small></span>
      </div>
    </div>
  );
}
