import { LabelledSegmented } from "../SegmentedControl";
import { L } from "../../lib/hints/core";

/** “Opponent: follows the opening / varies his play”: the same control on the opening card and above the openings list. */
export default function OpponentVary({ value, onChange }: { value: boolean; onChange: (next: boolean) => void }) {
  return (
    <LabelledSegmented
      label={L("Adversaire", "Opponent")}
      value={value ? "varies" : "follows"}
      onChange={(next) => onChange(next === "varies")}
      options={[{ value: "follows", label: L("Suit l'ouverture", "Follows the opening") }, { value: "varies", label: L("Varie son jeu", "Varies his play") }]}
    />
  );
}
