import { Chess, type Move, type Square } from "chess.js";
import { lineWinsMaterial, replyThreatMarks, type OpponentChoice } from "./hints";
import { L, PIECE_VALUES, piecesAlongRay, replayLine, SLIDER_DIRECTIONS, vary, withTurn } from "./hints/core";
import { captureGain, theirPiece } from "./hints/question";
import { findDiscoveredAttack } from "./tacticalExtra";
import { exerciseThemes, TACTIC_THEMES, type TacticThemeId } from "./tacticThemes";
import type { ReviewMove } from "./types";

/** `squares`: the pieces concerned, shown once answered; `theme`: the signal to find, null in a quiet position. */
export type SignalQuestion = { choices: OpponentChoice[]; confirmed: string; revealed: string; squares: Square[]; theme: TacticThemeId | null };

type Color = "w" | "b";
type Family = "king" | "fork" | "line" | "defender" | "loose";
type Signal = { family: Family; theme: TacticThemeId; squares: Square[] };

const FAMILIES: Family[] = ["king", "fork", "line", "defender", "loose"];
const THEME_FAMILY: Partial<Record<TacticThemeId, Family>> = {
  mate: "king", "back-rank": "king", smothered: "king", "double-check": "king", fork: "fork", pin: "line", skewer: "line", discovered: "line",
  overload: "defender", deflection: "defender", removal: "defender", hanging: "loose", trapped: "loose",
};
/** The usual name of each family, for the wrong answers. */
const USUAL: Record<Family, TacticThemeId> = { king: "mate", fork: "fork", line: "pin", defender: "overload", loose: "hanging" };
/** Beyond this score (in centipawns), a position is not called quiet. */
const QUIET_EVAL = 150;

function signalName(theme: TacticThemeId): string {
  if (theme === "mate") return L("Roi exposé", "Exposed king");
  if (theme === "back-rank") return L("Faiblesse du couloir", "Back-rank weakness");
  // “Hanging” covers pawns too: the answer stays a piece-neutral “en prise”.
  if (theme === "hanging") return L("Pièce en prise", "Hanging piece");
  return TACTIC_THEMES.find((item) => item.id === theme)!.label;
}

/** Why this is a signal, in the words Galahad completes “Oui : …” with. */
function signalReason(theme: TacticThemeId, captured: string | null): string {
  switch (theme) {
    case "back-rank": return L("sa dernière rangée est faible, il y a un mat", "their back rank is weak, there is a mate");
    case "smothered": return L("il y a un mat à l’étouffée", "there is a smothered mate");
    case "double-check": return L("un double échec est possible", "a double check is available");
    case "fork": return L("une fourchette est possible", "a fork is available");
    case "pin": return L("il y a un clouage à exploiter", "there is a pin to exploit");
    case "skewer": return L("une enfilade est possible", "a skewer is available");
    case "discovered": return L("une attaque à la découverte est possible", "a discovered attack is available");
    case "overload": return L("un de ses défenseurs est surchargé", "one of their defenders is overloaded");
    case "deflection": return L("un de ses défenseurs peut être dévié", "one of their defenders can be deflected");
    case "removal": return L("un de ses défenseurs peut être éliminé", "one of their defenders can be removed");
    case "hanging": return captured ? L(`${captured} est en prise`, `${captured} is hanging`) : L("une de ses pièces est en prise", "one of their pieces is hanging");
    default: return L("son roi est exposé, il y a un mat", "their king is exposed, there is a mate");
  }
}

const play = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const winningCapture = (chess: Chess, move: Move) => Boolean(move.captured) && !move.flags.includes("e") && captureGain(chess, move) > 0;
const forkTargets = (fen: string, uci: string) => [...new Set(replyThreatMarks(fen, uci).filter((mark) => !mark.kind).map((mark) => mark.square as Square))];
const unique = (squares: Square[]) => [...new Set(squares)];

/**
 * The signals the best move uses, each one checked on the board and with the pieces to show; the engine line must cash it in.
 * A motif that only appears later in the line is not claimed: there is nothing to point at in the position on screen.
 */
function usedSignals(move: ReviewMove, chess: Chess, themes: TacticThemeId[]): Signal[] {
  const { fenBefore: fen, bestUci } = move;
  const pv = move.pv?.[0] === bestUci ? move.pv! : [bestUci!];
  const line = replayLine(fen, pv.slice(0, 7)) ?? [play(fen, bestUci!)];
  const [best, reply, next] = line;
  const me = chess.turn();
  const them: Color = me === "w" ? "b" : "w";
  const king = chess.findPiece({ type: "k", color: them })[0];
  const after = new Chess(best.after);

  if ((move.evalBeforeMate ?? 0) > 0) {
    const theme = themes.includes("back-rank") ? "back-rank" : themes.includes("smothered") ? "smothered" : "mate";
    return [{ family: "king", theme, squares: [king] }];
  }

  const taken = winningCapture(chess, best);
  // “Hanging” only when the piece itself is won, or traded for a cheaper one (a pawn takes a defended knight): an exchange of
  // equals that nets a pawn on its square (Bxc3 bxc3 Qxc3) is not a hanging knight.
  const cheaper = PIECE_VALUES[best.piece] < PIECE_VALUES[best.captured!] ? PIECE_VALUES[best.piece] : 0;
  const free = taken && captureGain(chess, best) >= PIECE_VALUES[best.captured!] - cheaper;
  const hanging: Signal[] = free ? [{ family: "loose", theme: "hanging", squares: [best.to] }] : [];
  if (!taken && !lineWinsMaterial(fen, pv)) return [];
  /** A later move of the player takes on one of these squares. */
  const cashed = (squares: Square[]) => line.some((item, index) => index > 0 && index % 2 === 0 && Boolean(item.captured) && squares.includes(item.to));
  const signals: Signal[] = [];

  const targets = forkTargets(fen, bestUci!);
  if (targets.length >= 2 && cashed(targets)) signals.push({ family: "fork", theme: "fork", squares: targets });

  const checkers = after.isCheck() ? after.attackers(king, me) : [];
  if (checkers.length > 1) signals.push({ family: "king", theme: "double-check", squares: [king] });
  else if (checkers.length === 1 && checkers[0] !== best.to) signals.push({ family: "line", theme: "discovered", squares: [checkers[0], king] });
  else {
    const found = findDiscoveredAttack(me, best.from, best.to, chess, after);
    if (found && (best.captured || cashed([found.target]))) signals.push({ family: "line", theme: "discovered", squares: [found.slider, found.target] });
  }

  const marks = replyThreatMarks(fen, bestUci!);
  for (const front of marks.filter((mark) => mark.kind === "pin")) {
    const behind = marks.find((mark) => mark.kind === "anchor" && mark.from === front.square);
    if (!behind) continue;
    const squares = [front.square, behind.square] as Square[];
    // A pin that was already there pays off at once (the pinned defender cannot recapture); a new one must pay off later.
    if (!(front.from !== best.to && best.captured) && !cashed(squares)) continue;
    const [first, second] = squares.map((square) => after.get(square)!.type);
    signals.push({ family: "line", theme: PIECE_VALUES[first] > PIECE_VALUES[second] ? "skewer" : "pin", squares });
    break;
  }

  if (reply && next?.captured && next.to !== best.to && chess.get(next.to)?.color === them) {
    const guards = chess.attackers(next.to, them);
    if (best.captured && guards.includes(best.to)) {
      signals.push({ family: "defender", theme: "removal", squares: unique([best.to, next.to]) });
    } else if (reply.to === best.to && guards.includes(reply.from) && !new Chess(reply.after).attackers(next.to, them).includes(reply.to)) {
      // The defender had to take back: it was doing two jobs. Otherwise it was lured away.
      signals.push({ family: "defender", theme: best.captured ? "overload" : "deflection", squares: unique([reply.from, next.to]) });
    }
  }

  // A piece worth more than a pawn simply en prise is what the eye must catch first.
  return taken && PIECE_VALUES[best.captured!] >= 3 ? [...hanging, ...signals] : [...signals, ...hanging];
}

/** The king still behind at least two of its pawns, on its first two ranks. */
function sheltered(chess: Chess, color: Color): boolean {
  const [file, rank] = chess.findPiece({ type: "k", color })[0];
  const forward = color === "w" ? 1 : -1;
  if ((color === "w" ? Number(rank) : 9 - Number(rank)) > 2) return false;
  let pawns = 0;
  for (const side of [-1, 0, 1]) {
    const column = String.fromCharCode(file.charCodeAt(0) + side);
    if (column < "a" || column > "h") continue;
    if ([1, 2].some((step) => {
      const piece = chess.get(`${column}${Number(rank) + forward * step}` as Square);
      return piece?.type === "p" && piece.color === color;
    })) pawns += 1;
  }
  return pawns >= 2;
}

/** A check whose checking piece is not simply lost. */
function safeCheck(move: Move): boolean {
  if (!/[+#]/.test(move.san)) return false;
  const after = new Chess(move.after);
  const gain = move.captured ? PIECE_VALUES[move.captured] : 0;
  return !after.moves({ verbose: true }).some((reply) => reply.to === move.to && reply.captured && captureGain(after, reply) > gain);
}

/** A rook, bishop or queen already lined up on two opposing pieces. */
function standingLine(chess: Chess, me: Color): boolean {
  return chess.board().flat().some((piece) => {
    if (!piece || piece.color !== me || (piece.type !== "r" && piece.type !== "b" && piece.type !== "q")) return false;
    return SLIDER_DIRECTIONS[piece.type].some((direction) => {
      const [front, behind] = piecesAlongRay(chess, piece.square, direction);
      if (!front || !behind || front.color === me || behind.color === me) return false;
      if (behind.type === "k") return true;
      return front.type !== "p" && behind.type !== "p" && PIECE_VALUES[behind.type] !== PIECE_VALUES[front.type]
        && Math.max(PIECE_VALUES[behind.type], PIECE_VALUES[front.type]) > PIECE_VALUES[piece.type];
    });
  });
}

/** An opposing piece guarding two pieces that are both attacked. */
function busyDefender(chess: Chess, me: Color): boolean {
  const guarded = new Map<Square, number>();
  for (const piece of chess.board().flat()) {
    if (!piece || piece.color === me || piece.type === "k" || !chess.attackers(piece.square, me).length) continue;
    for (const guard of chess.attackers(piece.square, piece.color)) {
      if (chess.get(guard)!.type !== "k") guarded.set(guard, (guarded.get(guard) ?? 0) + 1);
    }
  }
  return [...guarded.values()].some((count) => count >= 2);
}

/** Everything the player could point at in the position, good or not: none of these may be offered as a wrong answer. */
function visibleSignals(chess: Chess): Set<Family> {
  const fen = chess.fen();
  const me = chess.turn();
  const them: Color = me === "w" ? "b" : "w";
  const moves = chess.moves({ verbose: true });
  const seen = new Set<Family>();
  if (!sheltered(chess, them) || moves.some((move) => safeCheck(move))) seen.add("king");
  if (moves.some((move) => winningCapture(chess, move))) seen.add("loose");
  if (moves.some((move) => forkTargets(fen, move.lan).length >= 2)) seen.add("fork");
  if (standingLine(chess, me) || moves.some((move) => replyThreatMarks(fen, move.lan).some((mark) => mark.kind)
    || findDiscoveredAttack(me, move.from, move.to, chess, new Chess(move.after)))) seen.add("line");
  if (busyDefender(chess, me)) seen.add("defender");
  return seen;
}

/** Both sides still have two pieces: in an endgame, a quiet-looking move often hides the whole point. */
const isMiddlegame = (chess: Chess) => (["w", "b"] as const).every((color) =>
  chess.board().flat().filter((piece) => piece?.color === color && piece.type !== "p" && piece.type !== "k").length >= 2);

/** Balanced middlegame where the engine line stays calm for two moves each: no capture, check or promotion. */
function isQuiet(move: ReviewMove, chess: Chess): boolean {
  const { fenBefore: fen, bestUci, pv, evalBefore, evalBeforeMate } = move;
  if (evalBeforeMate != null || typeof evalBefore !== "number" || Math.abs(evalBefore) > QUIET_EVAL) return false;
  if (!isMiddlegame(chess) || pv?.[0] !== bestUci || (pv?.length ?? 0) < 4) return false;
  const line = replayLine(fen, pv!.slice(0, 4));
  return Boolean(line?.every((item) => !item.captured && !item.promotion && !/[+#]/.test(item.san)));
}

/** The board, the themes and the proven signal of an exercise where nothing threatens the player; null otherwise. */
function readSignal(move: ReviewMove) {
  const { fenBefore: fen, bestUci } = move;
  const chess = new Chess(fen);
  if (!bestUci || chess.isCheck() || chess.isGameOver()) return null;
  const opponent = chess.turn() === "w" ? "b" : "w";
  // Something threatens the player: that comes first, and is the other question.
  const threats = withTurn(fen, opponent);
  if (threats.moves({ verbose: true }).some((reply) => reply.san.endsWith("#") || (reply.captured && captureGain(threats, reply) > 0))) return null;

  const themes = exerciseThemes(move);
  // The point is then to parry, not to strike.
  if (themes.includes("defense") || themes.includes("exposed-king")) return null;
  return { chess, themes, signal: usedSignals(move, chess, themes)[0] };
}

/** The signal there is to find, without building the question: cheap enough to sort a whole pool of exercises. */
export function signalTheme(move: ReviewMove): TacticThemeId | null {
  try {
    return readSignal(move)?.signal?.theme ?? null;
  } catch {
    return null;
  }
}

/**
 * “Do you see a tactical signal?”, when nothing threatens the player: the question is whether the position is worth calculating.
 * Galahad only states what the board proves: a signal the best move uses and whose pieces he can show, or “no signal” in a
 * calm middlegame with nothing to point at (asked one time in two). null in every other case: better no question than a doubtful one.
 */
export function signalQuestion(move: ReviewMove, random = Math.random): SignalQuestion | null {
  const { fenBefore: fen } = move;
  try {
    const read = readSignal(move);
    if (!read) return null;
    const { chess, themes, signal } = read;
    // Without a proven signal, only a position where there is truly nothing to point at can be asked.
    if (!signal && (themes.length > 0 || !isQuiet(move, chess) || vary(fen, ["ask", "skip"]) === "skip")) return null;

    const present = visibleSignals(chess);
    if (!signal && present.size) return null;
    if (signal) present.add(signal.family);
    for (const theme of themes) {
      const family = THEME_FAMILY[theme];
      if (family) present.add(family);
    }
    const decoys = FAMILIES.filter((family) => !present.has(family))
      .map((family) => ({ family, order: random() })).sort((first, second) => first.order - second.order)
      .map((item) => item.family)
      .slice(0, signal ? 2 : 3);
    if (!decoys.length) return null;
    const named = [
      ...(signal ? [{ text: signalName(signal.theme), correct: true }] : []),
      ...decoys.map((family) => ({ text: signalName(USUAL[family]), correct: false })),
    ].map((choice) => ({ choice, order: random() })).sort((first, second) => first.order - second.order).map((item) => item.choice);
    const choices: OpponentChoice[] = [...named, { text: L("Aucun signal", "No signal"), correct: !signal }];

    if (!signal) {
      return {
        choices,
        squares: [],
        theme: null,
        confirmed: L("Oui, aucun signal : position calme. Améliore tes pièces.", "Yes, no signal: a quiet position. Improve your pieces."),
        revealed: L("Non, rien à exploiter ici : position calme. Améliore tes pièces.", "No, nothing to exploit here: a quiet position. Improve your pieces."),
      };
    }

    const victim = signal.theme === "hanging" ? chess.get(signal.squares[0]) : undefined;
    const reason = signalReason(signal.theme, victim ? theirPiece(victim.type, signal.squares[0]) : null);
    return {
      choices,
      // Only the weaknesses on their side: the player's own pieces (the slider of a discovered attack) would show the move to play.
      squares: signal.squares.filter((square) => chess.get(square)?.color !== chess.turn()),
      theme: signal.theme,
      confirmed: L(`Oui : ${reason}. À toi de calculer.`, `Yes: ${reason}. Now calculate.`),
      revealed: L(`Non : ${reason}. À toi de calculer.`, `No: ${reason}. Now calculate.`),
    };
  } catch {
    return null;
  }
}
