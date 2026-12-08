/**
 * The sentence Galahad says in a workshop about a move: what the move he gives does, or what the opponent's move threatens.
 * Everything is read on the position; a move with nothing verifiable to say is given alone.
 */
import { Chess, type Move, type Square } from "chess.js";
import { legalMoves } from "../legalMoves";
import { definite, isDefended, L, PIECE_NAMES, PIECE_VALUES, pieceName, piecesAlongRay, SLIDER_DIRECTIONS, SQUARES, theirs, withTurn } from "./core";
import { describeThreatFindings } from "./rejected";
import { solutionExplanation } from "./solution";

const CENTRE = ["d4", "e4", "d5", "e5"];
const FILE_LETTERS = "abcdefgh";

/** The piece of the mover that the move newly lets the opponent win: the most valuable one, or null. */
function offered(after: Chess, move: Move): { type: keyof typeof PIECE_NAMES; square: Square } | null {
  const foe = move.color === "w" ? "b" : "w";
  const before = withTurn(move.before, foe);
  const wasTakable = new Set(legalMoves(before).filter((option) => option.captured).map((option) => option.to));
  const takable = legalMoves(after).filter((option) => option.captured);
  let best: { type: keyof typeof PIECE_NAMES; square: Square } | null = null;
  for (const { to, piece } of takable) {
    const target = after.get(to);
    if (!target || target.color !== move.color || wasTakable.has(to === move.to ? move.from : to)) continue;
    const loose = !isDefended(after, to, move.color);
    if (target.type === "p" ? !loose : !loose && PIECE_VALUES[piece] >= PIECE_VALUES[target.type]) continue;
    // A capture that can be recaptured is an exchange; only a clearly bigger piece left behind is an offer.
    if (move.captured && (to === move.to || PIECE_VALUES[target.type] <= PIECE_VALUES[move.captured] + 1)) continue;
    if (!best || PIECE_VALUES[target.type] > PIECE_VALUES[best.type]) best = { type: target.type, square: to };
  }
  return best;
}

const offerText = ({ type }: { type: keyof typeof PIECE_NAMES }) =>
  type === "p" ? L("offre un pion", "offers a pawn") : L(`offre ${pieceName(type)}`, `offers ${pieceName(type)}`);

/** Bishop or queen newly aimed at f7 (f2), the weak point next to the king, directly or behind a bishop. */
function aimsAtWeakPoint(after: Chess, move: Move): string | null {
  if (move.piece !== "b" && move.piece !== "q") return null;
  const weak = move.color === "w" ? "f7" : "f2";
  const rank = move.color === "w" ? "8" : "1";
  const king = after.findPiece({ type: "k", color: move.color === "w" ? "b" : "w" })[0];
  if (after.get(weak)?.type !== "p" || (king !== `e${rank}` && king !== `g${rank}`)) return null;
  if (new Chess(move.before).attackers(weak, move.color).includes(move.from)) return null;
  for (const direction of SLIDER_DIRECTIONS.b) {
    const [first, second] = piecesAlongRay(after, move.to, direction);
    if (first?.square === weak && move.piece === "b") {
      return move.from[1] === (move.color === "w" ? "1" : "8") ? L(`développe le fou, qui vise ${weak}`, `develops the bishop, aiming at ${weak}`) : L(`place le fou face à ${weak}`, `puts the bishop on the diagonal to ${weak}`);
    }
    if (first?.type === "b" && first.color === move.color && second?.square === weak) return L(`vise ${weak} avec le fou`, `aims at ${weak} together with the bishop`);
  }
  return null;
}

/** What a quiet pawn move does for the opening: the centre, a square for a bishop, a push or a square denied. */
function pawnIdea(after: Chess, move: Move, gambit: boolean): string | null {
  if (move.piece !== "p") return null;
  const foe = move.color === "w" ? "b" : "w";
  const forward = move.color === "w" ? 1 : -1;
  const file = move.to[0];
  const attacks = [-1, 1].flatMap((side) => {
    const letter = FILE_LETTERS[FILE_LETTERS.indexOf(file) + side];
    return letter ? [`${letter}${Number(move.to[1]) + forward}` as Square] : [];
  });
  // c3 / e3 behind the d-pawn: the push to d4 is now supported.
  const push = (move.color === "w" ? "d4" : "d5") as Square;
  if ((file === "c" || file === "e") && attacks.includes(push) && !after.get(push) && withTurn(after.fen(), move.color).moves({ verbose: true }).some((next) => next.piece === "p" && next.from[0] === "d" && next.to === push)) {
    return L(`prépare ${push}`, `prepares ${push}`);
  }
  if (!"de".includes(file)) {
    const struck = attacks.find((square) => CENTRE.includes(square) && after.get(square)?.type === "p" && after.get(square)?.color === foe);
    if (struck) return L(`attaque le pion ${struck}, au centre`, `attacks the central pawn on ${struck}`);
    const held = attacks.find((square) => CENTRE.includes(square));
    if (held && (file === "c" || file === "f")) return L(`contrôle la case centrale ${held}`, `controls the central square ${held}`);
  }
  // A flank pawn given up is a gambit: what it could do next is not the point.
  if (gambit || !"abgh".includes(file)) return null;
  const bishop = SQUARES.find((square) => after.get(square)?.type === "b" && after.get(square)?.color === move.color && withTurn(after.fen(), move.color).moves({ square, verbose: true }).some(({ to }) => to === move.from));
  if (bishop && bishop[1] !== (move.color === "w" ? "1" : "8")) return L(`laisse la case ${move.from} au fou`, `leaves ${move.from} for the bishop`);
  const next = withTurn(after.fen(), move.color).moves({ square: move.to, verbose: true }).find((option) => !option.captured);
  if (next) {
    const pushed = new Chess(next.after);
    const target = SQUARES.find((square) => {
      const piece = pushed.get(square);
      return piece?.color === foe && piece.type !== "p" && piece.type !== "k" && pushed.attackers(square, move.color).includes(next.to);
    });
    if (target) {
      const { type } = after.get(target)!;
      return L(`prépare ${next.san}, contre ${theirs(type)} ${PIECE_NAMES[type]} ${target}`, `prepares ${next.san}, against ${theirs(type)} ${PIECE_NAMES[type]} on ${target}`);
    }
  }
  const foeBefore = withTurn(move.before, foe).moves({ verbose: true });
  for (const square of attacks) {
    const visitor = foeBefore.find((option) => option.to === square && (option.piece === "n" || option.piece === "b"));
    if (visitor) return L(`empêche ${definite(visitor.piece)} ${PIECE_NAMES[visitor.piece]} adverse de venir en ${square}`, `keeps the enemy ${PIECE_NAMES[visitor.piece]} out of ${square}`);
  }
  return null;
}

/** A second attacker joins on f7 (f2) while only the king defends it: no material to win at once, yet the classic threat. */
function crowdsWeakPoint(after: Chess, move: Move): string | undefined {
  const weak = move.color === "w" ? "f7" : "f2";
  const foe = move.color === "w" ? "b" : "w";
  const attackers = after.attackers(weak, move.color);
  const defenders = after.attackers(weak, foe);
  const joins = after.get(weak)?.type === "p" && attackers.length > 1 && attackers.includes(move.to) && !new Chess(move.before).attackers(weak, move.color).includes(move.from);
  return joins && defenders.length === 1 && after.get(defenders[0])?.type === "k" ? L(`menace ton pion ${weak}, que seul ton roi défend`, `threatens your ${weak} pawn, which only your king defends`) : undefined;
}

/** What the opponent's move just played newly threatens, said to the player; null if nothing. */
export function opponentThreat(fen: string, san: string): string | null {
  try {
    const after = new Chess(fen);
    const move = after.move(san);
    const mate = after.isCheck() ? undefined : withTurn(after.fen(), move.color).moves({ verbose: true }).find((next) => next.san.endsWith("#"));
    let threat = mate && L(`menace de mater en ${mate.to}`, `threatens mate on ${mate.to}`);
    if (!threat) {
      // What the piece already threatened from its previous square is not news.
      const old = new Set(describeThreatFindings(new Chess(fen), move.from, move.color).map(({ text }) => text));
      // A pinned pawn (the d-pawn in front of the king) is no threat worth announcing.
      const news = describeThreatFindings(after, move.to, move.color).filter(({ text }) => !old.has(text) && !text.startsWith(L("ton pion", "your pawn")));
      threat = news.sort((a, b) => b.weight - a.weight)[0]?.text ?? crowdsWeakPoint(after, move);
    }
    if (!threat) return null;
    const link = threat.startsWith(L("menace", "threatens")) ? L(" et ", " and ") : L(" : ", ": ");
    return `${L("L’adversaire joue", "Your opponent plays")} ${move.san}${link}${threat}.`;
  } catch {
    return null;
  }
}

export function givenMove(fen: string, san: string): string {
  const play = L("Joue", "Play");
  try {
    const chess = new Chess(fen);
    const before = new Chess(fen);
    const move = chess.move(san);
    const base = solutionExplanation(fen, move.lan, undefined, true) ?? `${move.san}.`;
    const gift = chess.isCheckmate() ? null : offered(chess, move);
    // A capture, a check, castling or a direct threat is already the reason of the move.
    const plain = !move.captured && !chess.isCheck() && !before.isCheck() && !move.san.startsWith("O-O") && !describeThreatFindings(chess, move.to, move.color).length;
    if (!plain) return `${play} ${gift ? `${base.replace(/\.$/, "")}${L(", et ", ", and ")}${offerText(gift)}.` : base}`;
    const idea = aimsAtWeakPoint(chess, move) ?? pawnIdea(chess, move, gift !== null);
    const ideas = [gift ? offerText(gift) : null, idea].filter(Boolean);
    return ideas.length ? `${play} ${move.san}${L(" : ", ": ")}${ideas.join(L(" et ", " and "))}.` : `${play} ${base}`;
  } catch {
    return `${play} ${san}.`;
  }
}
