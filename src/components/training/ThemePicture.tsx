import { medalName, type MedalId } from "../../lib/themeRatings";
import { DRAWINGS, type DrawingId } from "./drawings";
import Medal from "./Medal";

/** Object of a theme or a workshop in full colour, on the lit background of the training cards: the left side of a list row. */
export function ThemePicture({ id }: { id: DrawingId }) {
  return <span className="theme-picture" aria-hidden="true"><svg viewBox="0 0 100 100"><g className="drawing">{DRAWINGS[id]}</g></svg></span>;
}

/** The medal held next to a `ThemePicture`: a plain coin, since the picture already shows the object, and its metal in words; an empty outline before the first one. */
export function MedalTag({ medal }: { medal: MedalId | null }) {
  return <span className="medal-tag"><Medal medal={medal} />{medal && medalName(medal)}</span>;
}
