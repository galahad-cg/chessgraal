import { useEffect } from "react";
import type { LucideIcon } from "lucide-react";
import { useShownMedals } from "../../hooks/useShownMedals";
import { L } from "../../lib/hints/core";
import { countMastery, nextMedal, type MasteryKind } from "../../lib/mastery";
import { announceMedals } from "../../lib/medalAwards";
import { medalMetal, medalName } from "../../lib/themeRatings";
import Medal from "./Medal";

/** Top of a workshop whose content is learned: its medal, how much is learned, what comes next. Takes the place of the counters in `WorkshopHeading`. */
export default function MasteryHeading({ kind, icon, learned, total, due, label }: {
  kind: MasteryKind;
  icon: LucideIcon;
  learned: number;
  /** Null when the base is too large to be learned whole. */
  total: number | null;
  due: number;
  /** “12 pièges appris sur 21”. */
  label: string;
}) {
  const held = countMastery(kind, learned, total);
  const medal = useShownMedals()(kind, held);
  // A medal waits for its award: neither it nor what follows shows yet.
  const waiting = held !== medal;
  const next = waiting ? null : nextMedal(learned, total, held);
  useEffect(() => { if (waiting) announceMedals(); }, [waiting, held]);
  const details = [
    due > 0 ? L(`${due} à revoir`, `${due} to review`) : "",
    next ? L(`encore ${next.left} pour ${medalMetal(next.id)}`, `${next.left} more to ${medalMetal(next.id)}`) : "",
  ].filter(Boolean).join(" · ");
  return <div className="mastery-heading">
    <Medal icon={icon} medal={medal} />
    <p>
      <strong>{label}</strong>
      {details && <span>{details.charAt(0).toUpperCase() + details.slice(1)}</span>}
    </p>
    {medal && <span className="mastery-metal">{medalName(medal)}</span>}
  </div>;
}
