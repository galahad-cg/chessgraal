import { useId, type ReactNode } from "react";
import type { MedalId } from "../../lib/themeRatings";
import { PIECE_OUTLINES } from "../../lib/boardPieces";

const CHALICE = "M16 21C16 41 26 53 36.5 54.5L36.5 57.5C33.5 58 33.5 62 36.5 62.5C36 68 33 71.5 25 73C22.5 73.5 22 76 22 79H58C58 76 57.5 73.5 55 73C47 71.5 44 68 43.5 62.5C46.5 62 46.5 58 43.5 57.5L43.5 54.5C54 53 64 41 64 21Z";
/** The same cup on a straight stem, without the knop. */
const PLAIN = "M16 21C16 41 26 53 36.5 54.5V63C36 68 33 71.5 25 73C22.5 73.5 22 76 22 79H58C58 76 57.5 73.5 55 73C47 71.5 44 68 43.5 63V54.5C54 53 64 41 64 21Z";
const HANDLES = { d: "M18 28C5 24 5 45 23 44M62 28C75 24 75 45 57 44", width: 3 };

type Drawing = {
  /** Piece engraved on the bowl, in the order of their value; none on the first cup. */
  piece?: "P" | "N" | "B" | "R" | "Q" | "K";
  /** Outline of the bowl, the stem and the foot. */
  body: string;
  /** Handles, drawn as thick strokes behind the bowl. */
  handles?: { d: string; width: number };
  /** Crown behind the rim. */
  crown?: string;
  /** Ornaments, over the cup. */
  front?: ReactNode;
};

const SCROLLS = { d: "M17 27C6 20 1 31 7 38C11 43 17 44 23 45M12 31C10 30 8.5 32 10 34M63 27C74 20 79 31 73 38C69 43 63 44 57 45M68 31C70 30 71.5 32 70 34", width: 2.6 };
/** Lines engraved under the rim and on the foot, clear of the piece. */
const SILVER_LINES = "M17 27.5C26 31 54 31 63 27.5M25 74.5H55";
const GOLD_LINES = SILVER_LINES + "M28 49C35 53 45 53 52 49";
const STONE = <circle className="cup-gem" data-gem="red" cx="40" cy="60" r="2.6" />;

const CROWN = "M20 21L18 7L29 13L40 3L51 13L62 7L60 21Z";
const PLATINUM_FRONT = <><path className="cup-engraving" d={GOLD_LINES} />{STONE}<circle className="cup-gem" data-gem="blue" cx="40" cy="11.5" r="2.4" /></>;

/**
 * One cup, richer at each step: it keeps what the one before had and adds to it, never moving or dropping a detail.
 * Plastic: bare and matt. Wood: varnish, a piece engraved. Bronze: handles. Silver: engraved lines, knop. Gold: scrolls, one more line, a stone. Platinum: a crown.
 * Diamond: two more stones, sparkles.
 * The piece engraved goes up too, from the pawn to the king.
 */
const CUPS: Record<MedalId, Drawing> = {
  plastic: { body: PLAIN },
  wood: { piece: "P", body: PLAIN },
  bronze: { piece: "N", body: PLAIN, handles: HANDLES },
  silver: { piece: "B", body: CHALICE, handles: HANDLES, front: <path className="cup-engraving" d={SILVER_LINES} /> },
  gold: { piece: "R", body: CHALICE, handles: SCROLLS, front: <><path className="cup-engraving" d={GOLD_LINES} />{STONE}</> },
  platinum: {
    piece: "Q",
    body: CHALICE,
    handles: SCROLLS,
    crown: CROWN,
    front: PLATINUM_FRONT,
  },
  diamond: {
    piece: "K",
    body: CHALICE,
    handles: SCROLLS,
    crown: CROWN,
    front: <>{PLATINUM_FRONT}
      <circle className="cup-gem" data-gem="blue" cx="24" cy="14.2" r="1.9" /><circle className="cup-gem" data-gem="blue" cx="56" cy="14.2" r="1.9" />
      <path className="cup-spark" d="M7 9Q7 14 12 14Q7 14 7 19Q7 14 2 14Q7 14 7 9ZM74 12Q74 16 78 16Q74 16 74 20Q74 16 70 16Q74 16 74 12ZM70 57.5Q70 62 74.5 62Q70 62 70 66.5Q70 62 65.5 62Q70 62 70 57.5ZM11 56.5Q11 60 14.5 60Q11 60 11 63.5Q11 60 7.5 60Q11 60 11 56.5Z" /></>,
  },
};

/** A week's cup: in its material once won, its outline before. `engraved` adds the piece, unreadable on a small one. Decorative: the text next to it says the same. */
export default function WeekCup({ cup, won, engraved = false }: { cup: MedalId; won: boolean; engraved?: boolean }) {
  const clip = useId();
  const { piece, body, handles, crown, front } = CUPS[cup];
  return <svg className="week-cup" data-metal={won ? cup : "none"} viewBox="0 0 80 82" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {won ? <>
      <clipPath id={clip}><path d={body} /></clipPath>
      {crown && <path className="metal-base metal-line" d={crown} />}
      {handles && <><path className="cup-handle-line" d={handles.d} strokeWidth={handles.width + 3} /><path className="cup-handle" d={handles.d} strokeWidth={handles.width} /></>}
      <path className="metal-base" d={body} />
      <g clipPath={`url(#${clip})`}>
        <path className="metal-shade" d="M48 18C50 38 46 50 41 56V80H68V18Z" opacity=".6" />
        {cup !== "plastic" && <path className="metal-light" d="M21 24C22 38 27 46 33 51C28.5 44 26.5 35 26.5 24Z" />}
      </g>
      {front}
      <path className="metal-line" d={body} />
      <ellipse className="metal-light metal-line" cx="40" cy="21" rx="24" ry="5" />
      <ellipse className="metal-dark" cx="40" cy="21.6" rx="20" ry="3.2" />
      {engraved && piece && <path className="metal-dark" d={PIECE_OUTLINES[piece]} transform="translate(31 31.5) scale(.56)" />}
    </> : <>
      {crown && <path className="metal-empty" d={crown} />}
      {handles && <path className="metal-empty cup-handle-empty" d={handles.d} />}
      <path className="metal-empty" d={body} />
      <ellipse className="metal-empty" cx="40" cy="21" rx="24" ry="5" />
    </>}
  </svg>;
}
