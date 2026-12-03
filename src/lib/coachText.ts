/** Move, square or castling at the start of a word: we do not touch the capital (« e4 » stays « e4 » after a full stop). */
const MOVE_START = /^(?:[a-h][1-8]|[a-h]x[a-h][1-8]|O-O)/;

/**
 * Galahad's text as it is read: neither em dash (« — »), nor semicolon, which make text look generated.
 * The semicolon becomes a full stop (the next sentence gets its capital, unless it starts with a move),
 * the em dash a comma.
 */
export function plainCoachText(text: string): string {
  if (!text.includes("—") && !text.includes(";")) return text;
  return text
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s*;\s*/g, (_match, offset: number, whole: string) => {
      const rest = whole.slice(offset + _match.length);
      const before = whole.slice(0, offset);
      // « …. ; » or « …, ; »: no doubled punctuation.
      const lead = /[.!?…:]$/.test(before) ? "" : ".";
      if (rest === "" ) return lead;
      const word = /^\S+/.exec(rest)?.[0] ?? "";
      const letter = word.charAt(0);
      const upper = letter !== letter.toUpperCase() && !MOVE_START.test(word) ? "\u0000" : "";
      return `${lead} ${upper}`;
    })
    // Capital of the sentence after a transformed semicolon (marker \u0000 set above).
    .replace(/\u0000(\S)/g, (_match, letter: string) => letter.toUpperCase())
    .replace(/\u0000/g, "")
    .replace(/,\s*,/g, ",")
    .replace(/\s{2,}/g, " ");
}
