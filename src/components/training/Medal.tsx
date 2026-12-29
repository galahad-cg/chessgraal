import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { MedalId } from "../../lib/themeRatings";

/** A point at `angle` (in turns, from the top) and `radius` from the centre of the coin. */
const at = (angle: number, radius: number) => `${(24 + radius * Math.sin(angle * 2 * Math.PI)).toFixed(2)} ${(24 - radius * Math.cos(angle * 2 * Math.PI)).toFixed(2)}`;
const turns = (count: number) => Array.from({ length: count }, (_, i) => i / count);

const disc = (radius: number) => `M${at(0, radius)}A${radius} ${radius} 0 1 1 ${at(.5, radius)}A${radius} ${radius} 0 1 1 ${at(0, radius)}Z`;
/** An edge of round lobes. */
const lobes = (count: number, radius: number, bulge: number) => `M${at(0, radius)}${turns(count).map((turn) => `A${bulge} ${bulge} 0 0 1 ${at(turn + 1 / count, radius)}`).join("")}Z`;
/** Pointed rays around the coin, long and short in turn; `crowned` leaves the top free for the crown. */
const rays = (count: number, long: number, short: number, crowned = false) => turns(count).map((turn, i) => crowned && Math.min(turn, 1 - turn) < .12 ? ""
  : `M${at(turn - .42 / count, 18.5)}L${at(turn, i % 2 ? short : long)}L${at(turn + .42 / count, 18.5)}Z`).join("");

const LOBED = lobes(14, 20.6, 4.9);
const COIN = disc(19.4);
const BEADS = turns(24).map((turn) => `M${at(turn, 17.2)}h.01`).join("");
const CROWN = "M14.5 9.5L12.5 -1L18.8 3L24 -3.5L29.2 3L35.5 -1L33.5 9.5Q24 6.5 14.5 9.5Z";
const SPARKS = ["M4 1Q4 5.5 8.5 5.5Q4 5.5 4 10Q4 5.5 -.5 5.5Q4 5.5 4 1Z", "M45.5 2Q45.5 5.5 49 5.5Q45.5 5.5 45.5 9Q45.5 5.5 42 5.5Q45.5 5.5 45.5 2Z"];

type Drawing = {
  /** Outline of the coin. */
  edge: string;
  /** Radius of the face that carries the symbol. */
  face: number;
  /** Rays behind the coin. */
  behind?: string;
  /** Ring of beads around the face. */
  beads?: boolean;
  /** Ornaments over the coin. */
  front?: ReactNode;
};

/** Reflection on the plastic. */
const SHINE = <path className="plastic-shine" d={`M${at(.72, 16.8)}A16.8 16.8 0 0 1 ${at(.9, 16.8)}M${at(.955, 16.8)}h.01`} />;
/** Rings of the wood, open here and there, off the centre like those of a real trunk. */
const RINGS = <path className="wood-grain" d="M12.6 31.5A13.6 13.6 0 0 1 20 11M24.5 10.4A13.6 13.6 0 0 1 36.6 29M34 33.4A13.6 13.6 0 0 1 16.5 35.4M14.6 25A9.8 9.8 0 0 1 28 15.4M33.2 21A9.8 9.8 0 0 1 20 33.2" />;
const STONE = <circle className="cup-gem" data-gem="red" cx="24" cy="41.2" r="2.8" />;
const SIDE_STONES = <><circle className="cup-gem" data-gem="blue" cx="6.8" cy="24" r="2.3" /><circle className="cup-gem" data-gem="blue" cx="41.2" cy="24" r="2.3" /></>;
const CROWN_FRONT = <><path className="metal-base metal-line" d={CROWN} strokeLinejoin="round" /><circle className="cup-gem" data-gem="blue" cx="24" cy="4" r="2" /></>;

/**
 * One coin, richer at each step like the cups: it keeps what the one before had, or a grander version of it, and adds to it.
 * Plastic: bare and shiny. Wood: a slice of a trunk, its bark and its rings. Bronze: a lobed edge. Silver: a ring of beads. Gold: rays, a stone.
 * Platinum: a crown. Diamond: longer rays, two more stones, sparkles.
 */
const COINS: Record<MedalId, Drawing> = {
  plastic: { edge: disc(20.5), face: 0, front: SHINE },
  wood: { edge: disc(21.5), face: 17.5, front: RINGS },
  bronze: { edge: LOBED, face: 17 },
  silver: { edge: LOBED, face: 14.8, beads: true },
  gold: { edge: COIN, face: 14.8, beads: true, behind: rays(12, 24, 24), front: STONE },
  platinum: { edge: COIN, face: 14.8, beads: true, behind: rays(12, 24, 24, true), front: <>{CROWN_FRONT}{STONE}</> },
  diamond: {
    edge: COIN, face: 14.8, beads: true, behind: rays(16, 26.5, 23.5, true),
    front: <>{CROWN_FRONT}{STONE}{SIDE_STONES}{SPARKS.map((d) => <path key={d} className="cup-spark" d={d} />)}</>,
  },
};

/** A coin with a symbol struck in the metal earned, an outline before. Decorative: the text next to it says the same in words. */
export default function Medal({ icon: Icon, medal }: { icon: LucideIcon; medal: MedalId | null }) {
  const clip = useId();
  const coin = medal && COINS[medal];
  return <svg className="medal" data-metal={medal ?? "none"} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    {coin ? <>
      <clipPath id={clip}><path d={coin.edge} /></clipPath>
      {coin.behind && <path className="metal-base metal-line" d={coin.behind} strokeLinejoin="round" />}
      <path className="metal-base" d={coin.edge} />
      <g clipPath={`url(#${clip})`}><path className="metal-shade" d="M48 4V48H8Z" opacity=".45" /></g>
      <path className="metal-line" d={coin.edge} strokeLinejoin="round" />
      {coin.beads && <path className="medal-beads" d={BEADS} />}
      {coin.face > 0 && <>
        <circle className="metal-light metal-line" cx="24" cy="24" r={coin.face} />
        <path className="metal-rim" d={`M${at(.75, coin.face - 2)}A${coin.face - 2} ${coin.face - 2} 0 0 1 ${at(0, coin.face - 2)}`} />
      </>}
      {coin.front}
    </> : <circle className="metal-empty" cx="24" cy="24" r="22" />}
    <Icon x={14.5} y={14.5} width={19} height={19} strokeWidth={2.2} />
  </svg>;
}
