const corner = (index: number, radius: number) => `${(radius * Math.sin((index + .5) * Math.PI / 4)).toFixed(2)} ${(-radius * Math.cos((index + .5) * Math.PI / 4)).toFixed(2)}`;
const octagon = (radius: number) => `M${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => corner(i, radius)).join("L")}Z`;
/** The facets around the table, from one corner to another, clockwise. */
const facets = (...sides: number[]) => sides.map((i) => `M${corner(i, 10)}L${corner(i + 1, 10)}L${corner(i + 1, 5.6)}L${corner(i, 5.6)}Z`).join("");

/** A cut stone in its setting, a sapphire, an emerald or a ruby: a flat table, facets around it, lit from the top left. */
export default function Gem({ stone, x, y, size }: { stone: "sapphire" | "emerald" | "ruby"; x: number; y: number; size: number }) {
  return <g className="gem" data-gem={stone} transform={`translate(${x} ${y}) scale(${size / 10})`}>
    <circle className="gem-setting" r="13" />
    <path className="gem-base" d={octagon(10)} />
    <path className="gem-light" d={facets(5, 6, 7)} />
    <path className="gem-shade" d={facets(1, 2, 3)} />
    <path className="gem-table" d={octagon(5.6)} />
    <path className="gem-glint" d="M-4.6 .6L.6 -4.6H-2.4L-4.6 -2.4Z" />
  </g>;
}
