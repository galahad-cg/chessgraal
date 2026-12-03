import { getActiveLanguage } from "../i18n";

// The voice reads letters without a dictionary: « veut » would come out as « veute ». So the words are written to it as they are pronounced (in French; English is read as it is).

/** Words whose last consonant is heard, or that the rules would spoil. */
const KEEP = new Set(["galahad", "plus", "fils", "sens", "mars", "ours", "focus", "bonus", "stop", "buts", "sept", "huit", "ouest", "cher", "hier", "fier", "amer", "hiver", "enfer", "super", "tiers"]);

/** Words the rules cannot guess, including the short words they ignore. */
const WORDS: Record<string, string> = { échec: "échèque", échecs: "échèque", développe: "dévlope", développer: "dévlopé", développement: "dévlopeman", perd: "père", perds: "père", tour: "toure", est: "è", ont: "on", mot: "mo", mat: "matte", mats: "matte", pat: "patte", temps: "tan", camp: "can", camps: "can", appât: "apâ" };

/** What depends on the neighbouring words. */
const PHRASES: [RegExp, string][] = [
  [/\best un appât/g, "è t'un apâ"],
];

const ENDINGS: [RegExp, string][] = [
  [/[sx]$/, ""],
  // Before removing the consonants: « offert » would end up as « offer », then « offé ».
  [/(?<!v)(?<=..)er$/, "é"],
  // A bare « r » after the removed consonant is read badly: « retar » came out as « retardar ».
  [/(?<=[aou])r[dt]$/, "re"],
  // Without this line, these words would be read as plural verbs.
  [/^(cont|excell|précéd|souv|l|prés|abs|évid|différ|arg|pati|cli|inconvéni)ent$/, "$1an"],
  [/aient$/, "è"],
  [/ment$/, "man"],
  [/ient$/, "ien"],
  [/ent$/, "e"],
  [/end$/, "an"],
  [/anc$/, "an"],
  [/ez$/, "é"],
  [/et$/, "è"],
  [/(?<=[aeiouyéèêôîûnr])[tdp]$/, ""],
  [/ng$/, "n"],
  [/ai$/, "è"],
];

function spokenWord(word: string): string {
  const lower = word.toLowerCase();
  if (KEEP.has(lower)) return word;
  const spoken = WORDS[lower] ?? (lower.length < 4 ? lower : ENDINGS.reduce((text, [ending, sound]) => text.replace(ending, sound), lower));
  if (spoken === lower) return word;
  return word[0] === lower[0] ? spoken : spoken[0].toUpperCase() + spoken.slice(1);
}

// A sentence is at least 12 characters long: the model renders a one-word sentence badly, so it goes with the next one. The last alternative keeps the end of the text, even if short.
const CLAUSE = /[^,|:]{12,}?[.!?]+(?=\s)|[^|:]{6,}?,(?=\s)|[^|:]*:(?=\s)|[^|]*\||.*\S/gs;

/** The next piece takes almost a second to compute: after « Bien vu, », this wait would be heard as a long silence, so the beginning goes with what follows. */
const SHORTEST_CLAUSE = 12;

/** Cuts a text at sentence ends, commas, colons and after a « | »: the model marks neither commas nor colons, the pause is added between the pieces. A piece ending in « | » sticks to the next after a very short stop. */
export const spokenClauses = (text: string) => (text.match(CLAUSE) ?? []).reduce<string[]>((clauses, clause) => {
  const last = clauses.at(-1);
  if (last?.endsWith(",") && last.trim().length < SHORTEST_CLAUSE && !clause.endsWith("|")) clauses[clauses.length - 1] = last + clause;
  else clauses.push(clause);
  return clauses;
}, []);

/** Rewrites a French text for the ear; the result must never be displayed. Measured on the model: the voice falls back on a single « ? » and rises for sure only with three. */
export const spokenSpelling = (text: string) => getActiveLanguage() !== "fr" ? text.replace(/\s*\?+/g, " ???") : PHRASES.reduce((spoken, [phrase, sound]) => spoken.replace(phrase, sound), text).replace(/\p{L}+/gu, spokenWord).replace(/\s*\?+/g, " ???");
