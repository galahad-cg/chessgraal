import { useId } from "react";
import type { Cup } from "../../lib/weekCups";
import { KNIGHT_PATH } from "../../lib/boardPieces";

const BODY = "M8 11C8 31 18 43 28.5 44.5L28.5 47.5C25.5 48 25.5 52 28.5 52.5C28 58 25 61.5 17 63C14.5 63.5 14 65 14 68L50 68C50 65 49.5 63.5 47 63C39 61.5 36 58 35.5 52.5C38.5 52 38.5 48 35.5 47.5L35.5 44.5C46 43 56 31 56 11Z";

/** A week's cup: in its metal once won, an outline before. `engraved` adds the knight, unreadable on a small one. Decorative: the text next to it says the same. */
export default function WeekCup({ cup, engraved = false }: { cup: Cup | null; engraved?: boolean }) {
  const clip = useId();
  return <svg className="week-cup" data-cup={cup ?? "none"} viewBox="0 0 64 72" fill="none" strokeLinejoin="round" aria-hidden="true">
    {cup ? <>
      <clipPath id={clip}><path d={BODY} /></clipPath>
      <path className="week-cup-body" d={BODY} />
      <g clipPath={`url(#${clip})`}>
        <path className="week-cup-shade" d="M40 8C42 28 38 40 33 46L33 70L60 70L60 8Z" opacity=".6" />
        <path className="week-cup-light" d="M12 12C13 27 18 36 25 41C20 33 17.5 24 17.5 12Z" />
        <path className="week-cup-shade" d="M14 65.5H50V68H14Z" />
      </g>
      <path className="week-cup-line" d={BODY} />
      <ellipse className="week-cup-light week-cup-line" cx="32" cy="11" rx="24" ry="5" />
      <ellipse className="week-cup-dark" cx="32" cy="11.6" rx="20" ry="3.2" />
      {engraved && <path className="week-cup-dark" d={KNIGHT_PATH} transform="translate(22 18.5) scale(.62)" />}
    </> : <>
      <path className="week-cup-empty" d={BODY} />
      <ellipse className="week-cup-empty" cx="32" cy="11" rx="24" ry="5" />
    </>}
  </svg>;
}
