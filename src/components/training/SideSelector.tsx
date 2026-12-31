import { LabelledSegmented } from "../SegmentedControl";
import { L } from "../../lib/hints/core";
import "./SideSelector.css";

type Side = "w" | "b";

/** “Your side: White / Black”, with a disc in the colour of the pieces: for the lines of an opening. */
export default function SideSelector({ value, onChange }: { value: Side; onChange: (next: Side) => void }) {
  return (
    <LabelledSegmented
      label={L("Ton camp", "Your side")}
      value={value}
      onChange={onChange}
      options={(["w", "b"] as const).map((side) => ({ value: side, label: side === "w" ? L("Blancs", "White") : L("Noirs", "Black"), icon: <i className={`side-disc ${side}`} aria-hidden="true" /> }))}
    />
  );
}
