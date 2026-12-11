import { SegmentedControl } from "../SegmentedControl";
import { L } from "../../lib/hints/core";

/** “Opponent: follows the opening / varies his play”: the same control on the opening card and on the favourites card. */
export default function OpponentVary({ value, onChange }: { value: boolean; onChange: (next: boolean) => void }) {
  return (
    <div style={{ display: "grid", gap: 4, flex: "1 1 100%" }}>
      <span>{L("Adversaire", "Opponent")}</span>
      <div style={{ justifySelf: "start" }}>
        <SegmentedControl
          label={L("Adversaire", "Opponent")}
          value={value ? "varies" : "follows"}
          onChange={(next) => onChange(next === "varies")}
          options={[{ value: "follows", label: L("Suit l'ouverture", "Follows the opening") }, { value: "varies", label: L("Varie son jeu", "Varies his play") }]}
        />
      </div>
      {value && <span>{L("Environ une manche sur deux, l'adversaire sort de l'ouverture : une autre défense si tu as les Blancs, un autre premier coup si tu as les Noirs.", "In about every other round, the opponent leaves the opening: another defence if you have White, another first move if you have Black.")}</span>}
    </div>
  );
}
