import type { ReactNode } from "react";
import { CoachAvatarBadge } from "./training/ExerciseFeedback";
import "./HeroCard.css";

/** The centred card under Galahad (welcome screen, import): one main action per card. */
export function HeroCard({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={["hero-card", className].filter(Boolean).join(" ")}>
      <CoachAvatarBadge size={84} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
