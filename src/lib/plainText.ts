/** Text as a search compares it: lower-case, accent-free, straight apostrophes, a space for the hyphen between two words (“caro kann” finds “Caro-Kann”; “1-0” is left as is). */
export function plainText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f\u2060]/g, "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/([a-z])[-\u2010\u2011](?=[a-z])/g, "$1 ");
}

/** Small words that a name may leave out (“gambit du roi” finds “Gambit roi accepté”). */
const SMALL_WORDS = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "the", "of"]);

/** Whether a typed search finds a name: its text as it stands, or the start of each of its words, in any order. */
export function searchMatches(name: string, search: string): boolean {
  const text = plainText(name), query = plainText(search.trim());
  if (text.includes(query)) return true;
  const words = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const wanted = words(query).filter((word) => !SMALL_WORDS.has(word));
  return wanted.length > 0 && wanted.every((word) => words(text).some((candidate) => candidate.startsWith(word)));
}
