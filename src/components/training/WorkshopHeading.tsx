import type { ReactNode } from "react";

type WorkshopHeadingProps = {
  /** For screen readers only: on screen it would repeat the active tab. */
  title: string;
  /** What the workshop is, shown until something has been played in it. */
  intro: string;
  started: boolean;
  /** Counters, shown once there is something to count. */
  metrics?: [label: string, value: number | string][];
  /** Shown instead of the counters: the workshop's `MasteryHeading`. */
  children?: ReactNode;
};

/** Top of a workshop tab: a newcomer reads what it is, a returning player sees their figures, never both. */
export default function WorkshopHeading({ title, intro, started, metrics = [], children }: WorkshopHeadingProps) {
  return (
    <>
      <h3 className="sr-only">{title}</h3>
      {started ? children ?? (
        <div className="training-progress-metrics">
          {metrics.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
        </div>
      ) : (
        <div className="training-card-heading"><p>{intro}</p></div>
      )}
    </>
  );
}
