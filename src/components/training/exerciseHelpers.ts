import type { CapturedPiecesByColor } from "../../lib/captured";
import { L, inFrench } from "../../lib/hints/core";
import { SCORE_SENTENCE_START } from "../../lib/hints/reply";
import type { MotifCount } from "../../lib/tacticThemes";
import type { ExercisePlayers } from "../../lib/trainingQueue";

/** Information about the original game that completes the exercise board (identical to the Review's). */
export type ExerciseContext = {
  players?: ExercisePlayers;
  /** Pieces captured in the game before the move being worked on (real history). */
  captured?: CapturedPiecesByColor;
  /** Positions of the game before the one being worked on, for “Explore”. */
  lead?: string[];
  /** Previous opponent move, for the last-move outline. */
  previousMoveUci?: string;
  /** Time remaining for each side before the move (or “--:--” with an explanation). */
  clocks?: { w: string; b: string; note?: string };
  /** The move being worked on is the one that left theory: opening left and known moves (said once the exercise is solved, so as not to give away the solution). */
  theoryNote?: string;
  /** Weakness of the diagnosis to which this position belongs, with the practical rule to remember. */
  theme?: { id: string; title: string; rule: string; tips: string[] };
  /** Motifs missed in the player's mistakes, to say of a motif that it keeps coming back (said once the exercise is solved). */
  motifs?: { faults: number; missed: MotifCount[] };
};

/** Mistakes per theme since the app was opened, and state of the last reminder: the coach only gives a tip after several mistakes on the same theme. */
const TIP_EVERY_MISTAKES = 3;
const themeMistakes = new Map<string, number>();
const themeTipState = new Map<string, { at: number; next: number }>();

/** Counts a mistake on the theme; returns a tip (alternating) every `TIP_EVERY_MISTAKES` mistakes, otherwise null. */
export function registerMistake(theme: { id: string; tips: string[] }): string | null {
  const mistakes = (themeMistakes.get(theme.id) ?? 0) + 1;
  themeMistakes.set(theme.id, mistakes);
  if (!theme.tips.length) return null;
  const state = themeTipState.get(theme.id) ?? { at: 0, next: Math.floor(Math.random() * theme.tips.length) };
  if (mistakes - state.at < TIP_EVERY_MISTAKES) return null;
  themeTipState.set(theme.id, { at: mistakes, next: state.next + 1 });
  return theme.tips[state.next % theme.tips.length];
}

/** Score (centipawns, for the player) from which “you are better” is true. */
const ADVANTAGE_CP = 150;

/** Does the failed attempt illustrate the theme? Otherwise the tip would be off topic; the calculation, opening and endgame themes hold for any attempt. */
export function tipFits(themeId: string, attempt: { lostMaterial: boolean; mateAgainst: boolean; mateAvailable: boolean; advantageCp: number }): boolean {
  if (themeId === "safety") return attempt.lostMaterial || attempt.mateAgainst;
  if (themeId === "missed-mate") return attempt.mateAvailable;
  if (themeId === "conversion") return attempt.mateAvailable || attempt.advantageCp >= ADVANTAGE_CP;
  return true;
}

export function uciForMove(move: {
  from: string;
  to: string;
  promotion?: string;
}): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

/** A reason that begins like this has the move as its subject. */
const REASON_VERB = /^(améliore|développe|gagne|menace|met|occupe|pare|pousse|prend|prive|protège|improves|develops|wins|gains|threatens|puts|moves|occupies|parries|pushes|takes|captures|deprives|protects|supports|frees|controls|aims|places|settles|prepares|gives|forces|doubles|connects|activates|active|passe|obtient|entre|escorte|rapproche|soutient|libère|double les|relie|contrôle|installe|empêche|éloigne|attaque l[ea]|prépare|chasse|élimine|force|donne|ouvre|évite|lance|écarte|quitte|gets|enters|escorts|brings|stops|draws|attacks|drives|removes|clears|rules|opens|avoids|sets|leaves) /;
/** “après sa réponse, tu gagnes…”, “en 2 coups, …”, “plus loin, …”: it has its own subject, and its own commas. */
const REASON_LATER = /^(après|au bout de|en \d|\d+ coups|plus loin|after|in \d|\d+ moves|later on)/;

/** “Dc6 : a ; b.” → “a et b”: the “;” is hard to read in a bubble. */
function reasonsOf(explanation: string): string {
  return explanation
    .split(L(" : ", ": "))
    .slice(1)
    .join(L(" : ", ": "))
    .replace(/(^| ; )fourchette (du|de la) ([^,]+), qui attaque /g, (_m, start, article, name) => `${start}${article === "du" ? "le" : "la"} ${name} fait une fourchette : ${article === "du" ? "il" : "elle"} attaque `)
    .replace(/(^| ; )fork by the ([^,]+), attacking /g, (_m, start, name) => `${start}the ${name} makes a fork: it attacks `)
    .replace(/\.$/, "")
    .split(" ; ")
    .filter(Boolean)
    .reduce((text, reason, index, all) => {
      if (!index) return reason;
      const verb = REASON_VERB.test(reason);
      // “tu gagnes 4 points et met ton pion à l’abri” would give the verb the wrong subject: a new sentence.
      if (REASON_LATER.test(reason) || (verb && !REASON_VERB.test(all[index - 1]))) return `${text}. ${verb ? `${L("Il", "It")} ${reason}` : `${reason[0].toUpperCase()}${reason.slice(1)}`}`;
      return `${text}${L(" et ", " and ")}${reason}`;
    }, "");
}

/** “Dc6 : a ; b.” → “Il a et b.”, to be attached after the sentence that names the move; empty without a reason. */
export function reasonTail(explanation: string): string {
  const reasons = reasonsOf(explanation);
  if (!reasons) return "";
  return ` ${REASON_VERB.test(reasons) ? `${L("Il", "It")} ${reasons}` : `${reasons[0].toUpperCase()}${reasons.slice(1)}`}.`;
}

/** An acceptable move that has a purpose is said by that purpose; otherwise, only its gap from the reference justifies it. */
export function acceptableSentence(san: string, explanation: string, margin: number): string {
  const reasons = reasonsOf(explanation);
  return REASON_VERB.test(reasons) ? `${L("Coup acceptable", "Acceptable move")}${L(" : ", ": ")}${san} ${reasons}.` : `${L("Coup acceptable", "Acceptable move")}${L(" : ", ": ")}${L(`${san} reste à moins de ${margin} pion de la référence.`, `${san} stays within ${margin} pawn of the reference.`)}${reasonTail(explanation)}`;
}

/** “Dc6 : a ; b.” → “Dc6. Il a et b.” */
export function solutionSentence(explanation: string): string {
  return `${explanation.split(L(" : ", ": "))[0].replace(/\.$/, "")}.${reasonTail(explanation)}`;
}

/**
 * The question before the move: simple wordings that name the opponent's colour (“{c}”: les Blancs / les Noirs, White / Black), which also says whose move it is.
 * All stay neutral: “Rien d'immédiat” may be the right answer, none must suggest that a threat exists.
 */
export const OPPONENT_QUESTION_LINES_EN = [
  "What would {c} like to play?",
  "If you had {c}, what move would you play?",
  "Which move would {c} love to play?",
  "What would you play in {c}’s place?",
  "What does {c} want to play?",
  "What would {c} do if they moved again right now?",
  "If it were {c}’s turn, what would they play?",
  "In your opinion, what move does {c} have in mind?",
  "What is {c} cooking up?",
  "Which move would {c} try?",
] as const;
export const OPPONENT_QUESTION_LINES = [
  "Qu’est-ce que les {c} aimeraient jouer ?",
  "Si tu avais les {c}, quel coup jouerais-tu ?",
  "Quel coup les {c} aimeraient-ils jouer ?",
  "Que jouerais-tu à la place des {c} ?",
  "Que voudraient jouer les {c} ?",
  "Que feraient les {c} s’ils rejouaient tout de suite ?",
  "Si c’était aux {c} de jouer, que joueraient-ils ?",
  "À ton avis, quel coup les {c} ont-ils en tête ?",
  "Que mijotent les {c} ?",
  "Quel coup tenteraient les {c} ?",
] as const;
/** A wording does not come back until five others have gone by. */
const QUESTION_LINE_GAP = 5;
let recentQuestionLines: string[] = [];

/** Last line of a refusal message: “Avec le meilleur coup, ta position pouvait être égale. Ici, elle devient moins bonne.” (or its English equivalent), displayed separately. */
export const ENGINE_SCORE_LINE = new RegExp(`\\n((?:${SCORE_SENTENCE_START})[^\\n]*\\.)$`);

export function nextQuestionLine(): string {
  const lines: readonly string[] = inFrench() ? OPPONENT_QUESTION_LINES : OPPONENT_QUESTION_LINES_EN;
  const choices = lines.filter((line) => !recentQuestionLines.includes(line));
  const line = choices[Math.floor(Math.random() * choices.length)];
  recentQuestionLines = [...recentQuestionLines, line].slice(-QUESTION_LINE_GAP);
  return line;
}

let lastTheme: { exercise: string; id: string; news: boolean } | null = null;

/** The theme is announced only if it changes from one exercise to the next. Same answer at every render of an exercise, and at every attempt. */
export function themeIsNews(exercise: string, id: string): boolean {
  if (lastTheme?.exercise !== exercise) lastTheme = { exercise, id, news: id !== lastTheme?.id };
  return lastTheme.news;
}

