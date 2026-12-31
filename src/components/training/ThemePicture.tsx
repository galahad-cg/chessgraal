import type { MedalId } from "../../lib/themeRatings";
import { DRAWINGS, type DrawingId } from "./drawings";
import Medal from "./Medal";

/** Left side of a list row: the object of a theme or a workshop in full colour, on the lit background of the training cards. Where medals are earned, `medal` strikes the object in its medal instead (null before the first one: a question mark). */
export function ThemePicture({ id, medal }: { id: DrawingId; medal?: MedalId | null }) {
  return <span className="theme-picture" aria-hidden="true">
    {medal === undefined ? <svg viewBox="0 0 100 100"><g className="drawing">{DRAWINGS[id]}</g></svg> : <Medal symbol={id} medal={medal} />}
  </span>;
}
