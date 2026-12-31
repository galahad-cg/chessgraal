import { useId, type ReactNode } from "react";
import type { MedalId } from "../../lib/themeRatings";
import { DRAWINGS, MYSTERY, type DrawingId } from "./drawings";

/** A point at `angle` (in turns, from the top) and `radius` from the centre of the coin. */
const at = (angle: number, radius: number) => `${(24 + radius * Math.sin(angle * 2 * Math.PI)).toFixed(2)} ${(24 - radius * Math.cos(angle * 2 * Math.PI)).toFixed(2)}`;
const turns = (count: number) => Array.from({ length: count }, (_, i) => i / count);

const disc = (radius: number) => `M${at(0, radius)}A${radius} ${radius} 0 1 1 ${at(.5, radius)}A${radius} ${radius} 0 1 1 ${at(0, radius)}Z`;
/** A star of wide points. */
const star = (count: number, tip: number, hollow: number) => `M${turns(count).map((turn) => `${at(turn, tip)}L${at(turn + .5 / count, hollow)}`).join("L")}Z`;
/** A flat-sided edge, one side up. */
const sides = (count: number, radius: number) => `M${turns(count).map((turn) => at(turn + .5 / count, radius)).join("L")}Z`;
/** Pointed rays around the coin, long and short in turn. */
const rays = (count: number, long: number, short: number) => turns(count).map((turn, i) => `M${at(turn - .42 / count, 18.5)}L${at(turn, i % 2 ? short : long)}L${at(turn + .42 / count, 18.5)}Z`).join("");

/** The side of each ray turned away from the light. */
const raysShade = (count: number, long: number, short: number) => turns(count).map((turn, i) => `M${at(turn, 18.5)}L${at(turn, i % 2 ? short : long)}L${at(turn + .42 / count, 18.5)}Z`).join("");
/** A slice of the coin between two angles, the way a struck metal throws the light back. */
const slice = (from: number, to: number) => `M24 24L${at(from, 32)}L${at((from + to) / 2, 34)}L${at(to, 32)}Z`;

const STAR = star(8, 24.4, 19.4);
const OCTAGON = sides(8, 22.6);
const COIN = disc(19.4);
const BEADS = turns(24).map((turn) => `M${at(turn, 17.2)}h.01`).join("");
const SPARKS = ["M8 -3.3Q8 0.5 11.8 0.5Q8 0.5 8 4.3Q8 0.5 4.2 0.5Q8 0.5 8 -3.3Z", "M40 -2.5Q40 0.5 43 0.5Q40 0.5 40 3.5Q40 0.5 37 0.5Q40 0.5 40 -2.5Z"];

type Drawing = {
  /** Outline of the coin. */
  edge: string;
  /** Radius of the face that carries the symbol. */
  face: number;
  /** Rays behind the coin, and their side in the shade. */
  behind?: string;
  behindShade?: string;
  /** How the metal takes the light, on the edge and on the face. */
  edgeLight?: ReactNode;
  faceLight?: ReactNode;
  /** Ring of beads around the face. */
  beads?: boolean;
  /** Ornaments over the coin. */
  front?: ReactNode;
};

/** Plastic: a moulded token, with the blocks of a poker chip on its rim and the crisp curved reflection of a glossy toy. */
const BLOCKS = <><path className="metal-shade" d="M48 4V48H8Z" opacity=".35" /><path className="plastic-block" d={turns(8).map((turn) => `M${at(turn + 1 / 16, 16)}L${at(turn + 1 / 16, 22)}`).join("")} /></>;
const GLOSS = <><path className="metal-base" d={disc(17)} /><path className="metal-shade" d="M42 6V42H6Z" opacity=".3" /><path className="plastic-gloss" d="M4 4H40Q17 11 8 34Z" /></>;
const SHINE = <path className="plastic-shine" d={`M${at(.74, 14.2)}A14.2 14.2 0 0 1 ${at(.89, 14.2)}M${at(.945, 14.2)}h.01`} />;
/** Rings of the wood, open here and there, off the centre like those of a real trunk. */
const RINGS = <path className="wood-grain" d="M12.6 31.5A13.6 13.6 0 0 1 20 11M24.5 10.4A13.6 13.6 0 0 1 36.6 29M34 33.4A13.6 13.6 0 0 1 16.5 35.4M14.6 25A9.8 9.8 0 0 1 28 15.4M33.2 21A9.8 9.8 0 0 1 20 33.2" />;
const SIDE_SHADE = <path className="metal-shade" d="M48 4V48H8Z" opacity=".45" />;
/** Bronze: satin, wide soft reflections one inside the other. */
const SATIN_EDGE = <><path className="metal-shade" d={slice(.06, .34) + slice(.5, .74)} opacity=".5" /><path className="metal-shade" d={slice(.13, .27)} opacity=".5" /><path className="metal-light" d={slice(.79, .97)} opacity=".45" /><path className="metal-light" d={slice(.84, .92) + slice(.38, .45)} opacity=".6" /></>;
const SATIN_FACE = <><path className="metal-base" d={slice(.04, .32) + slice(.54, .82)} opacity=".4" /><path className="metal-base" d={slice(.11, .25) + slice(.61, .75)} opacity=".45" /></>;
/** Silver and gold: polished, white streaks facing each other, the shade between them. */
const POLISHED_EDGE = <><path className="metal-shade" d={slice(.08, .3) + slice(.5, .72)} opacity=".7" /><path className="metal-light" d={slice(.8, .96) + slice(.36, .44)} /><path className="metal-glint" d={slice(.86, .9)} /></>;
const POLISHED_FACE = <><path className="metal-base" d={slice(.06, .3) + slice(.56, .8)} opacity=".6" /><path className="metal-glint" d={slice(.86, .93) + slice(.37, .42)} opacity=".9" /></>;
const POLISHED = { edgeLight: POLISHED_EDGE, faceLight: POLISHED_FACE };
/** Platinum: satin, brushed across. */
const BRUSHED_FACE = <><path className="metal-base" d={slice(.14, .5)} opacity=".6" /><path className="brushed" d={[-16, -13.4, -11, -8, -5.6, -3, 0, 2.4, 5, 8, 10.4, 13, 16].map((x) => `M${8 + x} 40L${40 + x} 8`).join("")} /></>;
/** Diamond: a flat table and eight facets around it, each one with its own light. */
const FACETS = turns(8).map((turn) => `M${at(turn, 11)}L${at(turn + 1 / 8, 11)}L${at(turn + 1 / 16, 15.5)}Z`);
const GIRDLE = turns(8).map((turn) => `M${at(turn, 11)}L${at(turn - 1 / 16, 15.5)}L${at(turn, 17)}L${at(turn + 1 / 16, 15.5)}Z`);
const CUT_FACE = <><path className="metal-base" d={[0, 1, 2, 3, 4].map((i) => FACETS[i]).join("") + [1, 4, 6].map((i) => GIRDLE[i]).join("")} /><path className="metal-shade" d={FACETS[2] + FACETS[3] + GIRDLE[3]} opacity=".7" /><path className="metal-glint" d={FACETS[6] + FACETS[7] + GIRDLE[7]} />
  <path className="cut-edge" d={FACETS.join("") + GIRDLE.join("")} /></>;

/**
 * One coin, richer at each step like the cups: it keeps what the one before had, or a grander version of it, and adds to it.
 * Plastic: a glossy token with blocks on its rim. Wood: a slice of a trunk, its bark and its rings. Bronze: satin, eight flat sides. Silver: polished, those sides drawn out into eight points, a ring of beads. Gold: rays.
 * Platinum: brushed, more rays, long and short in turn. Diamond: cut in facets, longer rays, sparkles.
 * No stones, unlike the cups: at the size of a list they are mere dots that compete with the symbol.
 */
const COINS: Record<MedalId, Drawing> = {
  plastic: { edge: disc(21), face: 17, edgeLight: BLOCKS, faceLight: GLOSS, front: SHINE },
  wood: { edge: disc(21.5), face: 17.5, front: RINGS },
  bronze: { edge: OCTAGON, face: 16.5, edgeLight: SATIN_EDGE, faceLight: SATIN_FACE },
  silver: { edge: STAR, face: 14.8, beads: true, ...POLISHED },
  gold: { edge: COIN, face: 14.8, beads: true, behind: rays(12, 24, 24), behindShade: raysShade(12, 24, 24), ...POLISHED },
  platinum: { edge: COIN, face: 14.8, beads: true, behind: rays(16, 25.5, 22.5), behindShade: raysShade(16, 25.5, 22.5), edgeLight: POLISHED_EDGE, faceLight: BRUSHED_FACE },
  diamond: {
    edge: COIN, face: 14.8, beads: true, behind: rays(16, 28, 24.5), behindShade: raysShade(16, 28, 24.5), edgeLight: POLISHED_EDGE, faceLight: CUT_FACE,
    front: <>{SPARKS.map((d) => <path key={d} className="cup-spark" d={d} />)}</>,
  },
};

/** The medal still to win: a plain blank of dull dark metal, barer than the first medal so that winning one is always a step up. */
const MYSTERY_COIN: Drawing = { edge: disc(20.5), face: 17.5 };

/** A coin with a symbol struck in the metal earned; before, a dull one with a question mark, like the cup of the week. Decorative: the text next to it says the same in words. Without a symbol, a plain coin. */
export default function Medal({ symbol, medal }: { symbol?: DrawingId; medal: MedalId | null }) {
  const clip = useId();
  const coin = medal ? COINS[medal] : MYSTERY_COIN;
  return <svg className="medal" data-metal={medal ?? "none"} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <clipPath id={clip}><path d={coin.edge} /></clipPath>
    {coin.behind && <><path className="metal-base" d={coin.behind} /><path className="metal-shade" d={coin.behindShade} opacity=".7" /><path className="metal-line" d={coin.behind} strokeLinejoin="round" /></>}
    <path className="metal-base" d={coin.edge} />
    <g clipPath={`url(#${clip})`}>{coin.edgeLight ?? SIDE_SHADE}</g>
    <path className="metal-line" d={coin.edge} strokeLinejoin="round" />
    {coin.beads && <path className="medal-beads" d={BEADS} />}
    {coin.face > 0 && <>
      <clipPath id={`${clip}-face`}><circle cx="24" cy="24" r={coin.face} /></clipPath>
      <circle className="metal-light" cx="24" cy="24" r={coin.face} />
      <g clipPath={`url(#${clip}-face)`}>{coin.faceLight}</g>
      <circle className="metal-line" cx="24" cy="24" r={coin.face} />
      <path className="metal-rim" d={`M${at(.75, coin.face - 2)}A${coin.face - 2} ${coin.face - 2} 0 0 1 ${at(0, coin.face - 2)}`} />
    </>}
    {coin.front}
    {medal ? symbol && <g className="drawing" transform="translate(13.5 13.5) scale(.21)">{DRAWINGS[symbol]}</g>
      : <g transform="translate(24 24) scale(.84)">{MYSTERY}</g>}
  </svg>;
}
