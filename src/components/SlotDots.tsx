import { L } from "../lib/hints/core";

/** Two dots under Galahad's slot: displayed page (Galahad or variations); touching a dot opens it, like a swipe. */
export default function SlotDots({ second, onChange }: { second: boolean; onChange: (second: boolean) => void }) {
  return (
    <span className="slot-dots" role="group" aria-label={L("Galahad ou variantes", "Galahad or variations")}>
      <button type="button" aria-label="Galahad" aria-pressed={!second} onClick={() => onChange(false)} />
      <button type="button" aria-label={L("Variantes", "Variations")} aria-pressed={second} onClick={() => onChange(true)} />
    </span>
  );
}
