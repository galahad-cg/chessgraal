import { Chess, type Color, type Move, type Square } from "chess.js";
import { L, SQUARES } from "./hints/core";
import { passedPawns } from "./hints/line";
import { isPawnEnding, kingOf, outrunPawn, rankOf, squareRule, takesOpposition } from "./pawnEndings";

/**
 * What the best move of an endgame is about, read from the board and the first moves of the line: the passage to a pawn endgame, the
 * rule of the square, the opposition, a breakthrough, a new passed pawn. Each one is a fact of the position, never a judgement.
 */

/** Pieces other than kings and pawns, both sides together, up to which a position is an endgame. */
export const ENDGAME_PIECES = 4;
/** Moves of the line examined. */
const IDEA_PLIES = 7;

const pieceCount = (chess: Chess) => chess.board().flat().filter((piece) => piece && piece.type !== "p" && piece.type !== "k").length;
const pawnCount = (chess: Chess, color: Color) => chess.board().flat().filter((piece) => piece?.type === "p" && piece.color === color).length;
const other = (color: Color): Color => (color === "w" ? "b" : "w");

const FILES = "abcdefgh";
const distance = (a: string, b: string) => Math.max(Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])), Math.abs(rankOf(a) - rankOf(b)));

/** The passed pawns of `after` on a file where `before` had none, the most advanced first. */
function newPassedPawns(before: string, after: string, color: Color): Square[] {
  const files = new Set(passedPawns(before, color).map(([file]) => file));
  return passedPawns(after, color).filter(([file]) => !files.has(file)).sort((a, b) => (color === "w" ? rankOf(b) - rankOf(a) : rankOf(a) - rankOf(b)));
}

type IdeaKind = "outrun" | "square" | "pawn-ending" | "breakthrough" | "opposition" | "king" | "passed" | "extra-pawn";
/** `now`: the first move does it; otherwise a later move of the line. */
export type EndgameIdea = { kind: IdeaKind; text: string; now: boolean };
const idea = (kind: IdeaKind, text: string): EndgameIdea => ({ kind, text, now: true });

/** “ensuite” for the next move, “plus loin” beyond. */
const later = (ply: number) => (ply > 2 ? L("plus loin,", "later on,") : L("ensuite", "then"));

/** Pawns ahead both on `first` and at the end of the line; 0 if behind, level or out of a pawn endgame. */
const extraPawns = (first: Chess, last: Chess, me: Color): number =>
  Math.max(0, Math.min(...[first, last].map((chess) => (isPawnEnding(chess) ? pawnCount(chess, me) - pawnCount(chess, other(me)) : 0))));

/** “avec un pion de plus”. */
function pawnsUp(ahead: number): string {
  return ahead < 1 ? "" : ahead === 1 ? L(", avec un pion de plus", ", a pawn up") : L(`, avec ${ahead} pion(s) de plus`, `, ${ahead} pawn(s) up`);
}

/** The last pieces come off: “passe en finale de pions, où son roi ne rattrape pas ton pion a4”. */
function pawnEndingReached(moves: Move[], me: Color): EndgameIdea | null {
  if (!pieceCount(new Chess(moves[0].before))) return null;
  const at = moves.findIndex((move) => isPawnEnding(new Chess(move.after)));
  if (at < 0) return null;
  const position = new Chess(moves[at].after);
  const ply = at - (at % 2);
  const runner = outrunPawn(position, me);
  const why = runner ? L(`, où son roi ne rattrape pas ton pion ${runner}`, `, where their king cannot catch your pawn on ${runner}`) : pawnsUp(extraPawns(position, new Chess(moves[moves.length - 1].after), me));
  const text = ply
    ? L(`${later(ply)} ${moves[ply].san}, passage en finale de pions${why}`, `${later(ply)} ${moves[ply].san}, reaching a pawn endgame${why}`)
    : L(`passe en finale de pions${why}`, `moves into a pawn endgame${why}`);
  return { kind: "pawn-ending", text, now: !ply };
}

/** Opposition that matters: their king has nothing else to move, or the kings face each other on a file at once (side by side, with pawn moves left, it is often a coincidence). */
function opposition(moves: Move[]): EndgameIdea | null {
  const stuck = (move: Move) => new Chess(move.after).moves({ verbose: true }).every((reply) => reply.piece === "k");
  const ply = moves.findIndex((move, index) => index % 2 === 0 && takesOpposition(move.before, move.lan)
    && (stuck(move) || (index === 0 && kingOf(new Chess(move.after), other(move.color))?.[0] === move.to[0])));
  if (ply < 0) return null;
  const yields = stuck(moves[ply]) ? L(", son roi doit céder le passage", ", their king has to give way") : "";
  const text = ply ? L(`${later(ply)} ${moves[ply].san} prend l’opposition${yields}`, `${later(ply)} ${moves[ply].san} takes the opposition${yields}`) : L(`prend l’opposition${yields}`, `takes the opposition${yields}`);
  return { kind: "opposition", text, now: !ply };
}

/** A pawn given up to clear the way of another: the established “breakthrough”. */
function breakthrough(moves: Move[], me: Color): EndgameIdea | null {
  const last = moves[moves.length - 1];
  if (moves[0].piece !== "p" || moves[0].captured || moves[1]?.captured !== "p") return null;
  // Beside the push: a passed pawn born elsewhere owes it nothing.
  const passed = newPassedPawns(moves[0].before, last.after, me).find(([file]) => Math.abs(FILES.indexOf(file) - FILES.indexOf(moves[0].to[0])) <= 1);
  return passed ? idea("breakthrough", L(`percée, qui crée un pion passé en ${passed}`, `breakthrough, which creates a passed pawn on ${passed}`)) : null;
}

/** The pawn that the king walks to from its first move and takes further on; null if it already attacks it (that threat is said elsewhere). */
function kingTarget(moves: Move[]): Square | null {
  if (moves[0].piece !== "k" || moves[0].captured) return null;
  const taken = moves.find((move, index) => index > 0 && index % 2 === 0 && move.piece === "k" && move.captured);
  if (taken?.captured !== "p" || new Chess(moves[0].before).get(taken.to)?.color !== other(moves[0].color)) return null;
  const left = distance(moves[0].to, taken.to);
  return left > 1 && left <= distance(moves[0].from, taken.to) ? taken.to : null;
}

/** The endgame idea of the line, or null outside an endgame or when nothing certain can be said. */
export function endgameIdea(moves: Move[]): EndgameIdea | null {
  const line = moves.slice(0, IDEA_PLIES);
  const [first] = line;
  if (!first || first.promotion || pieceCount(new Chess(first.before)) > ENDGAME_PIECES || line.some((move) => move.promotion)) return null;
  const me = first.color;
  const square = squareRule(first.before, first.lan);
  if (square?.kind === "outrun") return idea("outrun", L("pousse le pion passé, que son roi ne rattrape plus", "pushes the passed pawn, which their king can no longer catch"));
  if (square) return idea("square", L(`entre dans le carré du pion ${square.pawn}, ton roi le rattrape`, `enters the square of the pawn on ${square.pawn}, your king catches it`));
  const known = pawnEndingReached(line, me) ?? breakthrough(line, me) ?? opposition(line);
  if (known) return known;
  const target = kingTarget(line);
  if (target) return idea("king", L(`le roi va chercher le pion ${target}`, `the king goes after the pawn on ${target}`));
  // The pawn must survive the reply.
  const after = line[1]?.after ?? first.after;
  const [passed] = first.captured ? newPassedPawns(first.before, first.after, me).filter((pawn) => passedPawns(after, me).includes(pawn)) : [];
  if (passed) return idea("passed", L(`obtient un pion passé en ${passed}`, `gets a passed pawn on ${passed}`));
  const start = new Chess(first.before);
  const up = first.captured && isPawnEnding(start) ? extraPawns(new Chess(first.after), new Chess(line[line.length - 1].after), me) : 0;
  return up ? idea("extra-pawn", L("prend l’avantage matériel", "takes the lead in material")) : null;
}

/** What an endgame move leaves to remember; “any” holds for every endgame. */
function lessonOf(kind: IdeaKind | "check" | "any"): string {
  switch (kind) {
    case "outrun": return L("Règle du carré : trace le carré du pion jusqu’à sa case de promotion. Si le roi adverse ne peut pas y entrer, le pion va à dame tout seul.", "Rule of the square: draw the square from the pawn to its promotion square. If the enemy king cannot step into it, the pawn queens on its own.");
    case "square": return L("Règle du carré : trace le carré du pion adverse jusqu’à sa case de promotion. Si ton roi y entre, il le rattrape.", "Rule of the square: draw the square from the enemy pawn to its promotion square. If your king steps into it, it catches the pawn.");
    case "pawn-ending": return L("Avant d’échanger les dernières pièces, évalue la finale de pions : compte les pions, et regarde si un pion passé échappe au roi adverse.", "Before trading the last pieces, judge the pawn endgame: count the pawns, and see whether a passed pawn escapes the enemy king.");
    case "breakthrough": return L("Une percée donne un pion pour ouvrir la route à un autre : vérifie d’abord que le roi adverse est trop loin.", "A breakthrough gives up a pawn to clear the way for another: first check that the enemy king is too far away.");
    case "opposition": return L("Opposition : les deux rois se font face, une case entre eux. Celui qui doit jouer cède le passage.", "Opposition: the two kings face each other, one square apart. The one who has to move gives way.");
    case "king": return L("En finale, le roi est une pièce active : rapproche-le des pions, les tiens à escorter et ceux de l’adversaire à prendre.", "In an endgame, the king is an active piece: bring it closer to the pawns, yours to escort and the opponent’s to take.");
    case "passed": return L("Un pion passé n’a plus de pion adverse pour l’arrêter : avance-le dès que ses cases sont sûres, avec l’aide de ton roi.", "A passed pawn has no enemy pawn left to stop it: advance it as soon as its squares are safe, with your king’s help.");
    case "extra-pawn": return L("Dans une finale de pions, un pion de plus suffit souvent à gagner : sers-t’en pour créer un pion passé.", "In a pawn endgame, one extra pawn is often enough to win: use it to create a passed pawn.");
    case "check": return L("En finale, les rois ont peu d’abris : regarde d’abord tous les échecs, ils forcent les réponses.", "In an endgame, kings have little shelter: look at every check first, they force the replies.");
    default: return L("En finale, repère d’abord les pions passés et les pions que rien ne protège : un seul pion peut décider de la partie.", "In an endgame, first spot the passed pawns and the pawns nothing protects: a single pawn can decide the game.");
  }
}

/** The idea carried by the first move alone, a king's errand included; null when it is only further along the line. */
const ideaNow = (moves: Move[]): IdeaKind | null => {
  const known = endgameIdea(moves);
  return known?.now ? known.kind : !known && moves[0] && kingErrand(moves[0]) ? "king" : null;
};

/**
 * The lesson of an endgame mistake: the idea of the engine's line, unless the move played had the same one (it is then not what was
 * missed). `nowOnly`: a tactic already speaks, only an idea carried by the first move comes before it.
 */
export function missedEndgameLesson(best: Move[], played: Move[], nowOnly: boolean): string | null {
  const kind = ideaNow(best) ?? (nowOnly ? null : endgameIdea(best)?.kind ?? null);
  // Their king was already on the move: telling them to activate it would miss the point.
  if (kind === "king" && played[0]?.piece === "k") return null;
  return kind && kind !== ideaNow(played) && kind !== endgameIdea(played)?.kind ? lessonOf(kind) : null;
}

/**
 * The lesson of an endgame solution, from what its first move does. `tactic`: the idea of the tactic it carries (a fork…), which comes
 * before an idea that only appears further along the line, and before the general advice.
 */
export function endgameLesson(moves: Move[], tactic: string | null): string {
  const [first] = moves;
  const known = endgameIdea(moves);
  if (known?.now) return lessonOf(known.kind);
  if (tactic) return tactic;
  if (known) return lessonOf(known.kind);
  if (!first) return lessonOf("any");
  if (first.piece === "k" && !first.captured) return lessonOf("king");
  if (first.piece === "p") return lessonOf(!first.promotion && passedPawns(first.after, first.color).includes(first.to) ? "passed" : "any");
  return lessonOf(first.san.includes("+") && !first.captured ? "check" : "any");
}

/** “escorte le pion passé e5” or “rapproche le roi du pion f6”: what a quiet king move does in an endgame without queens; null otherwise. */
export function kingErrand(move: Move): string | null {
  const after = new Chess(move.after);
  if (move.piece !== "k" || move.captured || pieceCount(after) > ENDGAME_PIECES || after.board().flat().some((piece) => piece?.type === "q")) return null;
  const foe = other(move.color);
  const step = move.color === "w" ? 1 : -1;
  const escorted = passedPawns(move.after, move.color).find((pawn) => {
    // Still at home, it has nobody to follow yet.
    if ((move.color === "w" ? rankOf(pawn) : 9 - rankOf(pawn)) < 4) return false;
    const path = [`${pawn[0]}${rankOf(pawn) + step}`, `${pawn[0]}${move.color === "w" ? 8 : 1}`];
    return path.some((square) => distance(move.to, square) === 1 && distance(move.from, square) > 1);
  });
  if (escorted) return L(`escorte le pion passé ${escorted}`, `escorts the passed pawn on ${escorted}`);
  const foeKing = kingOf(after, foe);
  const nearer = SQUARES.filter((square) => {
    const pawn = after.get(square);
    if (pawn?.type !== "p" || pawn.color !== foe || distance(move.to, square) >= distance(move.from, square) || distance(move.to, square) > 2) return false;
    // A pawn that another pawn holds is not what the king walks to.
    return after.attackers(square, foe).every((from) => from === foeKing);
  }).sort((a, b) => distance(move.to, a) - distance(move.to, b))[0];
  if (!nearer) return null;
  return passedPawns(move.after, foe).includes(nearer)
    ? L(`rapproche le roi du pion passé adverse ${nearer}`, `brings the king closer to the enemy passed pawn on ${nearer}`)
    : L(`rapproche le roi du pion ${nearer}, qu’aucun pion ne protège`, `brings the king closer to the pawn on ${nearer}, which no pawn protects`);
}

/** “pousse le pion passé”, with how far it is and whether its king already holds the promotion square. */
export function passedPawnPush(move: Move): string {
  const left = move.color === "w" ? 8 - rankOf(move.to) : rankOf(move.to) - 1;
  const king = kingOf(new Chess(move.after), move.color);
  const goal = `${move.to[0]}${move.color === "w" ? 8 : 1}`;
  if (king && king !== goal && distance(king, goal) === 1) return L(`pousse le pion passé, le roi tient la case de promotion ${goal}`, `pushes the passed pawn, the king holds the promotion square ${goal}`);
  if (left === 1) return L("pousse le pion passé, à une case de la promotion", "pushes the passed pawn, one square from promotion");
  if (left === 2) return L("pousse le pion passé, à deux cases de la promotion", "pushes the passed pawn, two squares from promotion");
  return L("pousse le pion passé", "pushes the passed pawn");
}
