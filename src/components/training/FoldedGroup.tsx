import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { L } from "../../lib/hints/core";
import { tr } from "../../i18n";

/** A folded group of a workshop's list (family of endgames, group of openings or traps): picture, name and progress; open, its idea, a random session and its rows. */
export default function FoldedGroup({ picture, label, progress, idea, rounds, expanded, busy, onToggle, onStart, children }: {
  picture: ReactNode; label: string; progress: string; idea: string; /** Exercises in the random session. */ rounds: number;
  expanded: boolean; busy: boolean; onToggle: () => void; onStart: () => void; children: ReactNode;
}) {
  return (
    <section className={`theme-group${expanded ? " is-open" : ""}`}>
      <button type="button" className="theme-group-head has-chevron" aria-expanded={expanded} onClick={onToggle}>
        {picture}
        <span className="theme-group-titles">
          <strong>{label}</strong>
          <span>{progress}</span>
        </span>
        {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      </button>
      {expanded && (
        <div className="theme-group-body">
          <p className="theme-group-idea">{idea}</p>
          <button type="button" className="secondary-button" disabled={busy} title={`${L("Séance aléatoire", "Random session")} · ${label}`} onClick={onStart}>
            <Play size={16} aria-hidden="true" />{tr("thx.session", { count: rounds })}
          </button>
          <div className="training-queue">{children}</div>
        </div>
      )}
    </section>
  );
}
