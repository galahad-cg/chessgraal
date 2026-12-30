/** Twelve rounded lobes around 50, 50. */
const LOBES = 12;
const point = (index: number) => {
  const angle = (index / LOBES) * 2 * Math.PI;
  return `${(50 + 38 * Math.sin(angle)).toFixed(1)} ${(50 - 38 * Math.cos(angle)).toFixed(1)}`;
};
const EDGE = `M${point(0)}${Array.from({ length: LOBES }, (_, index) => `A10.6 10.6 0 0 1 ${point(index + 1)}`).join("")}Z`;
const CHECK = "M33 51L45 63L68 38";

/** Seal of what is done today (a card's exercise, the daily goal), drawn like the objects of the cards: cream, accent, dark outline. */
export default function DoneSeal() {
  return <svg className="done-seal" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <path className="is-edge" d={EDGE} />
    <circle className="is-face" cx="50" cy="50" r="32" />
    <path className="is-check-line" d={CHECK} />
    <path className="is-check" d={CHECK} />
  </svg>;
}
