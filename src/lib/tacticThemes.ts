import { Chess, type Square } from "chess.js";
import { getActiveLanguage } from "../i18n";
import { lbl, localizedFields } from "../i18n/labels";
import { endgameLesson, missedEndgameLesson } from "./endgameIdea";
import { endgamePrinciple } from "./endgamePrinciples";
import { forksAtOnce, opponentTurnFen, replayLine, solutionThemes } from "./hints";
import { moveCache } from "./moveFacts";
import type { ReviewMove } from "./types";

/** Tactical themes that can be recognised in an exercise's solution. */
export type TacticThemeId =
  | "mate"
  | "back-rank"
  | "smothered"
  | "fork"
  | "pin"
  | "skewer"
  | "discovered"
  | "double-check"
  | "intermezzo"
  | "hanging"
  | "trapped"
  | "overload"
  | "deflection"
  | "attraction"
  | "removal"
  | "promotion"
  | "defense"
  | "exposed-king"
  | "endgame";

/** Display order, from the most decisive to the most discreet. */
export const TACTIC_THEMES: { id: TacticThemeId; label: string; idea: string }[] = ([
  { id: "mate", label: "Mat", idea: "Le roi adverse n’a plus de case : cherche les échecs d’abord." },
  { id: "back-rank", label: "Mat du couloir", idea: "Le roi est enfermé derrière ses pions : une tour ou la dame sur la dernière rangée suffit." },
  { id: "smothered", label: "Mat étouffé", idea: "Le roi est muré par ses propres pièces : un cavalier suffit à le mater." },
  { id: "fork", label: "Fourchette", idea: "Une pièce attaque deux cibles à la fois. L’adversaire n’en sauve qu’une." },
  { id: "pin", label: "Clouage", idea: "Une pièce clouée est coincée devant une plus précieuse. Devant le roi, elle ne peut pas bouger. Sinon, si elle bouge, tu prends l’autre." },
  { id: "skewer", label: "Enfilade", idea: "La pièce de devant, la plus précieuse, doit s’écarter et livrer celle de derrière." },
  { id: "discovered", label: "Attaque à la découverte", idea: "Une pièce s’écarte et démasque l’attaque d’une autre." },
  { id: "double-check", label: "Double échec", idea: "Deux pièces donnent échec : seul le roi peut bouger." },
  { id: "intermezzo", label: "Coup intermédiaire", idea: "Avant de prendre, glisse un échec ou une menace plus forte : la prise attendra." },
  { id: "hanging", label: "Pièce ou pion en prise", idea: "Compte attaquants et défenseurs : la pièce ou le pion tombe s’ils ne suffisent pas." },
  { id: "trapped", label: "Pièce piégée", idea: "La pièce attaquée n’a plus de case sûre où fuir." },
  { id: "overload", label: "Surcharge", idea: "Un défenseur garde deux choses : il ne peut pas tout faire." },
  { id: "deflection", label: "Déviation", idea: "On attire un défenseur ailleurs pour frapper ce qu’il gardait." },
  { id: "attraction", label: "Attraction", idea: "On sacrifie pour attirer une pièce, souvent le roi, sur une case où elle se fait frapper." },
  { id: "removal", label: "Élimination du défenseur", idea: "On prend la pièce qui défendait, et la cible tombe." },
  { id: "promotion", label: "Promotion", idea: "Le pion va à dame : compte qui peut encore l’arrêter avant sa case de promotion." },
  { id: "defense", label: "Coup défensif", idea: "Avant de jouer, demande-toi : “que ferait l’adversaire s’il avait le trait ?” Le bon coup est celui qui pare cette menace." },
  { id: "exposed-king", label: "Roi exposé", idea: "Ton roi a peu de défenseurs : ferme les lignes qui mènent à lui avant de jouer ailleurs." },
  // Puzzles only: never detected in a game.
  { id: "endgame", label: "Finale", idea: "En finale, le roi est une pièce active : rapproche-le, et compte les coups des pions passés." },
] as { id: TacticThemeId; label: string; idea: string }[]).map((theme) => localizedFields(theme, ["label", "idea"]));

/** What a puzzle of this theme teaches: in a puzzle the exposed king is the opponent's, in the player's mistakes it is their own. */
export function puzzleIdea(id: TacticThemeId): string {
  return id === "exposed-king"
    ? lbl("Le roi adverse n’a plus de pions pour s’abriter : regarde d’abord tous les échecs, ils forcent ses réponses.")
    : TACTIC_THEMES.find((theme) => theme.id === id)!.idea;
}

/** Plays `uci` on `fen`; `null` if the move is unreadable or illegal. */
function tryMove(fen: string, uci: string | undefined) {
  if (!uci) return null;
  try {
    const chess = new Chess(fen);
    return { chess, move: chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) };
  } catch {
    return null;
  }
}

/**
 * The mistake was ignoring a threat: the best move is quiet, and the move played lets the opponent
 * take what was already threatened before, or mate. A pawn counts only if its capture is costly (it opens an attack);
 * the piece just moved, only if it was already attacked and fled to a bad square.
 */
export function parriedThreat(move: Pick<ReviewMove, "fenBefore" | "fenAfter" | "uci" | "bestUci" | "refutationUci" | "evalAfterMate" | "cpLoss">): boolean {
  const best = tryMove(move.fenBefore, move.bestUci);
  if (!best || best.move.captured || best.move.promotion || best.chess.isCheck()) return false;
  if ((move.evalAfterMate ?? 0) > 0) return true;
  const reply = tryMove(move.fenAfter, move.refutationUci)?.move;
  if (!reply?.captured || (reply.captured === "p" && move.cpLoss < 200)) return false;
  const before = new Chess(move.fenBefore);
  const from = move.uci.slice(0, 2) as Square;
  if (reply.to === move.uci.slice(2, 4)) return move.cpLoss >= 200 && before.attackers(from, before.turn() === "w" ? "b" : "w").length > 0;
  // The same capture was already possible if the opponent had had the move: the threat existed before the move.
  const threat = tryMove(opponentTurnFen(move.fenBefore), `${reply.from}${reply.to}`)?.move;
  return Boolean(threat?.captured);
}

/**
 * The mistake exposed the king: it costs a lot, and the opposing reply does not win a piece but comes to strike
 * the king or the squares around it. The attack that follows, not the material, makes the loss. Without an opposing queen
 * (endgame), or when the reply first targets the queen, it is not an exposed king.
 */
export function exposedKing(move: Pick<ReviewMove, "fenAfter" | "refutationUci" | "cpLoss">): boolean {
  if (move.cpLoss < 200) return false;
  const reply = tryMove(move.fenAfter, move.refutationUci);
  if (!reply?.move || reply.move.piece === "k" || (reply.move.captured && reply.move.captured !== "p")) return false;
  const { chess, move: hit } = reply;
  if (!chess.findPiece({ type: "q", color: hit.color }).length) return false;
  const king = chess.findPiece({ type: "k", color: chess.turn() })[0];
  if (!king) return false;
  if (chess.findPiece({ type: "q", color: chess.turn() }).some((square) => chess.attackers(square, hit.color).includes(hit.to))) return false;
  const file = king.charCodeAt(0);
  const rank = Number(king[1]);
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (file + df < 97 || file + df > 104 || rank + dr < 1 || rank + dr > 8) continue;
      const square = `${String.fromCharCode(file + df)}${rank + dr}` as Square;
      if (chess.attackers(square, hit.color).includes(hit.to)) return true;
    }
  }
  return false;
}

/** “Motif: Fork · Pin.”, named once the exercise is solved or the solution shown; `null` without a recognised motif. */
export function motifNote(move: ReviewMove): string | null {
  // A library problem carries its motif (that of the chosen session): it comes before what the analysis detects in addition.
  const labels = solvedThemes(move).map((id) => themeLabel(move, id));
  return labels.length ? `${lbl("Motif :")} ${labels.join(" · ")}.` : null;
}

/** The solution's motifs, with a library problem's motif first. */
export function solvedThemes(move: ReviewMove): TacticThemeId[] {
  return [...new Set([...(move.puzzle ? [move.puzzle.theme] : []), ...exerciseThemes(move)])];
}

/** Name of the motif; what is en prise is a pawn: we say so (“piece” does not designate pawns). */
export function themeLabel(move: ReviewMove, id: TacticThemeId): string {
  if (id !== "hanging") return TACTIC_THEMES.find((theme) => theme.id === id)!.label;
  return lbl(tryMove(move.fenBefore, move.bestUci)?.move.captured === "p" ? "Pion en prise" : "Pièce en prise");
}

/**
 * The endgame idea missed in one of the player's games; `null` when a tactic says more, or when the endgame principle, shown beside,
 * already names what the move neglected (opposition, rule of the square, passed pawn…).
 */
function missedEndgame(move: ReviewMove, tactic: TacticThemeId | undefined): string | null {
  if (move.puzzle || !move.bestUci || move.uci === move.bestUci || (tactic && tactic !== "hanging") || endgamePrinciple([move], 0, true)) return null;
  const line = move.pv?.[0] === move.bestUci ? move.pv : [move.bestUci];
  return missedEndgameLesson(replayLine(move.fenBefore, line) ?? [], replayLine(move.fenBefore, [move.uci, ...(move.refutationPv ?? [])]) ?? [], Boolean(tactic));
}

/** “To remember: …”, the idea of the first motif, to recognise the next one alone; `null` without a recognised motif or endgame idea. */
export function motifLesson(move: ReviewMove): string | null {
  const [id, tactic] = solvedThemes(move);
  // “Endgame” says nothing of the move: its lesson is that of the idea played (opposition, rule of the square…).
  const idea = id === "endgame" ? endgameLesson(replayLine(move.fenBefore, move.pv) ?? [], tactic ? puzzleIdea(tactic) : null) : missedEndgame(move, id) ?? (id && id === move.puzzle?.theme ? puzzleIdea(id) : id ? TACTIC_THEMES.find((theme) => theme.id === id)?.idea : undefined);
  return idea ? `${getActiveLanguage() === "fr" ? "À retenir :" : "Key point:"} ${idea}` : null;
}

/** A motif is “recurring” only from this number of mistakes that involved it: below this, it is an accident. */
const MIN_RECURRING_MOTIF = 3;

/** “This motif comes back: it was in 5 of your 14 mistakes.”, when the solution's motif has already cost several times; `null` otherwise. */
export function recurringMotifNote(move: ReviewMove, stats: { faults: number; missed: MotifCount[] }): string | null {
  const id = solvedThemes(move)[0];
  const entry = id ? stats.missed.find((motif) => motif.id === id) : undefined;
  if (!entry || entry.count < MIN_RECURRING_MOTIF) return null;
  return getActiveLanguage() === "fr"
    ? `Ce motif revient : il était dans ${entry.count} de tes ${stats.faults} fautes. Le chercher d’abord t’évite d’y retomber.`
    : `This motif keeps coming back: it was in ${entry.count} of your ${stats.faults} faults. Looking for it first helps you avoid falling for it again.`;
}

/** The tactic offered is searched only once per move. */
const punishCache = moveCache<TacticThemeId[]>("punish");

/** Tactic that the mistake offered to the opponent: themes of its reply (and the mate it allows). Old analyses have only the first move of the reply. */
export function punishThemes(move: ReviewMove): TacticThemeId[] {
  if (!move.refutationUci) return [];
  const known = punishCache.get(move);
  if (known) return known;
  const themes = new Set(solutionThemes(move.fenAfter, move.refutationUci, move.refutationPv ?? [move.refutationUci], move.san?.includes("x") ? move.uci.slice(2, 4) : null));
  if ((move.evalAfterMate ?? 0) > 0) themes.add("mate");
  // Faced with a mate, the material picked up on the way no longer counts.
  if (themes.has("mate")) { themes.delete("hanging"); themes.delete("trapped"); }
  const ordered = TACTIC_THEMES.map(({ id }) => id).filter((id) => themes.has(id));
  punishCache.set(move, ordered);
  return ordered;
}

/** Maximum number of tactics cited: beyond this, the list reads like jargon rather than an idea. */
const PUNISH_MAX = 2;

/** “In your game, the opponent could chain: mate, fork.”, the tactic the mistake offered them; `null` without a recognised motif, or for a mere piece en prise. */
export function punishNote(move: ReviewMove): string | null {
  const themes = punishThemes(move);
  // “Piece en prise” alone would repeat the reply, already said in the bubble (“Nxe5 to capture a pawn”).
  if (themes.length === 1 && themes[0] === "hanging") return null;
  const labels = themes.slice(0, PUNISH_MAX).map((id) => TACTIC_THEMES.find((theme) => theme.id === id)!.label.toLowerCase());
  if (!labels.length) return null;
  return getActiveLanguage() === "fr" ? `Dans ta partie, l’adversaire pouvait enchaîner : ${labels.join(", ")}.` : `In your game, your opponent could have followed up with: ${labels.join(", ")}.`;
}

/** Each position is examined only once. */
const cache = moveCache<TacticThemeId[]>("themes");

/** Themes of the exercise drawn from `move`: those of the engine's solution, and the mate it announced. */
export function exerciseThemes(move: ReviewMove): TacticThemeId[] {
  const known = cache.get(move);
  if (known) return known;
  const themes = new Set(move.bestUci ? solutionThemes(move.fenBefore, move.bestUci, move.pv, move.exchangeSquare ?? null) : []);
  // In the player's games only the best move is asked: a fork two moves later is not its motif. A puzzle is played to the end of its line.
  if (!move.puzzle && move.bestUci && themes.has("fork") && !forksAtOnce(move.fenBefore, move.bestUci, move.pv)) themes.delete("fork");
  if ((move.evalBeforeMate ?? 0) > 0 || move.tacticalMotifs?.some((motif) => motif.type === "missed-mate")) themes.add("mate");
  if (parriedThreat(move)) themes.add("defense");
  if (exposedKing(move)) themes.add("exposed-king");
  // The mistake was ignoring a threat: the defensive move is what to remember, before the accompanying motif (pin, fork…).
  const ordered = [...(themes.has("defense") ? ["defense" as const] : []), ...TACTIC_THEMES.map(({ id }) => id).filter((id) => id !== "defense" && themes.has(id))];
  cache.set(move, ordered);
  return ordered;
}

/** Themes that say nothing of a tactic found by the player: a piece simply taken, a defence, an exposed king. */
const NOT_A_TACTIC = new Set<TacticThemeId>(["hanging", "defense", "exposed-king"]);

/** Tactics carried by the move played, when it is the engine's: same rules as the exercises. */
export function playedTactics(move: ReviewMove): TacticThemeId[] {
  return move.uci === move.bestUci ? exerciseThemes(move).filter((id) => !NOT_A_TACTIC.has(id)) : [];
}

/** Tactics the player found in a game; one that takes several moves in a row (a mate in 3) counts once. `moves`: the player's own. */
export function countPlayedTactics(moves: ReviewMove[]): number {
  let previous: TacticThemeId[] = [];
  return moves.reduce((total, move) => {
    const themes = playedTactics(move);
    const goesOn = themes.some((id) => previous.includes(id));
    previous = themes;
    return total + (themes.length && !goesOn ? 1 : 0);
  }, 0);
}

export type MotifCount = { id: TacticThemeId; label: string; count: number };

/** Player mistakes taken into account: errors, blunders and missed opportunities. */
export function isFault(move: ReviewMove): boolean {
  return move.classification === "mistake" || move.classification === "blunder" || Boolean(move.missed);
}

/** On the player's mistakes: motifs the best move exploited (missed) and tactics offered to the opponent, from the most frequent to the rarest. */
export function motifStats(moves: ReviewMove[]): { faults: number; missed: MotifCount[]; offered: MotifCount[] } {
  const faults = moves.filter(isFault);
  const tally = (pick: (move: ReviewMove) => TacticThemeId[]) => TACTIC_THEMES
    .map(({ id, label }) => ({ id, label, count: faults.filter((move) => pick(move).includes(id)).length }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);
  return { faults: faults.length, missed: tally(exerciseThemes), offered: tally(punishThemes) };
}
