import { LabelledSegmented } from "../SegmentedControl";
import { L } from "../../lib/hints/core";
import "./SideSelector.css";

type Side = "w" | "b";

/** “Your side: White / Black”, with a disc in the colour of the pieces: the same control for openings and traps. */
export default function SideSelector({ value, onChange, counts }: { value: Side; onChange: (next: Side) => void; counts?: Record<Side, number> }) {
  return (
    <LabelledSegmented
      label={L("Ton camp", "Your side")}
      value={value}
      onChange={onChange}
      options={(["w", "b"] as const).map((side) => ({ value: side, label: side === "w" ? L("Blancs", "White") : L("Noirs", "Black"), icon: <i className={`side-disc ${side}`} aria-hidden="true" />, count: counts?.[side] }))}
    />
  );
}
