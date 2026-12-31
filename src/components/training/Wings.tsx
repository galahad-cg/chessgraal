/**
 * A blade of a left wing, from its root behind the cup or the coin up to its tip and back.
 * `middle` is where its lower half, the one in the shade, starts at the root.
 */
export const blade = (top: string, topCurve: string, tip: string, lowCurve: string, low: string, middle: string, middleCurve: string) =>
  ({ d: `M${top}Q${topCurve} ${tip}Q${lowCurve} ${low}Z`, shade: `M${middle}Q${middleCurve} ${tip}Q${lowCurve} ${low}Z` });

export type Blade = ReturnType<typeof blade>;

/** The wings of the last three cups and medals: the blades of the left one, the lowest first, and their mirror image in a drawing of this width. `shadow`: their outline alone. */
export default function Wings({ blades, width, shadow = false }: { blades: Blade[]; width: number; shadow?: boolean }) {
  const wing = blades.map(({ d, shade }) => shadow
    ? <path key={d} className="cup-shadow" d={d} />
    : <g key={d} strokeLinejoin="round"><path className="metal-light" d={d} /><path className="metal-shade wing-shade" d={shade} /><path className="metal-line" d={d} /></g>);
  return <>{wing}<g transform={`matrix(-1 0 0 1 ${width} 0)`}>{wing}</g></>;
}
