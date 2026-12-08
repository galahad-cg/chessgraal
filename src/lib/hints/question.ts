/** Opponent's threats and the question « What does the opponent want? ». */
import { Chess, type Color, type Move, type Square } from "chess.js";
import { describePiece, exchangeGain, inFrench, L, PIECE_NAMES, pieceName, PIECE_POSSESSIVES, PIECE_VALUES, pickAs, SQUARES, squareValues, vary, withTurn } from "./core";

/** Hint 1, the threat: pieces of the player on the move that are attacked and poorly protected, or a check to parry. */
export function threatHint(fen: string): string {
  const chess = new Chess(fen);
  if (chess.isCheck()) return inFrench() ? pickAs("ask-check", "Échec. Avant tout le reste, occupe-toi de ton roi.", "Ton roi est en échec : le reste attendra.", "Échec à ton roi. Comment t’en sors-tu ?") : pickAs("ask-check", "Check. Before anything else, see to your king.", "Your king is in check: the rest can wait.", "Check to your king. How do you get out of it?");

  const me = chess.turn();
  const opponent = me === "w" ? "b" : "w";
  const threatened: string[] = [];
  for (const square of SQUARES) {
    const piece = chess.get(square);
    if (!piece || piece.color !== me || piece.type === "k") continue;
    const attackers = chess.attackers(square, opponent);
    if (!attackers.length) continue;
    const defenders = chess.attackers(square, me).length;
    const cheapestAttacker = Math.min(
      ...attackers.map((from) => PIECE_VALUES[chess.get(from)?.type ?? "k"]),
    );
    // Real threat: piece with no defender, or attacked by a piece of lesser value.
    if (defenders === 0 || cheapestAttacker < PIECE_VALUES[piece.type] || exchangeGain(PIECE_VALUES[piece.type], squareValues(chess, attackers), squareValues(chess, chess.attackers(square, me))) > 0) {
      threatened.push(`${PIECE_POSSESSIVES[piece.type]} ${PIECE_NAMES[piece.type]} ${square}`);
    }
  }
  if (threatened.length) {
    return inFrench()
      ? pickAs("ask-threat", `Surveille ${threatened.join(", ")}.`, `Regarde ${threatened.join(", ")} : ça ne tient pas bien.`, `Il en veut à ${threatened.join(", ")}.`)
      : pickAs("ask-threat", `Keep an eye on ${threatened.join(", ")}.`, `Look at ${threatened.join(", ")}: it is not holding up well.`, `They are after ${threatened.join(", ")}.`);
  }
  // Nothing threatens the player: the round of forcing moves (checks, then captures), counted without being named.
  const lead = hasVulnerableTarget(chess, me)
    ? L("Rien d’immédiat ne te menace, mais une pièce adverse est mal gardée.", "Nothing immediate threatens you, but an enemy piece is poorly guarded.")
    : L("Rien d’immédiat ne te menace.", "Nothing immediate threatens you.");
  return `${lead} ${forcingTour(chess)}`;
}

/** « Do your round: 2 checks, one capture. Start with the checks. »: checks and captures of the player on the move, counted. */
function forcingTour(chess: Chess): string {
  const moves = chess.moves({ verbose: true });
  const isCheck = (move: Move) => /[+#]$/.test(move.san);
  const checks = moves.filter(isCheck).length;
  const captures = moves.filter((move) => move.captured && !isCheck(move)).length;
  if (!checks && !captures) return L("Ni échec ni prise pour toi : cherche une menace à créer.", "No check, no capture for you: look for a threat to create.");
  const fr = inFrench();
  const counts = [
    checks ? (fr ? (checks === 1 ? "un échec" : `${checks} échecs`) : checks === 1 ? "one check" : `${checks} checks`) : "",
    captures ? (fr ? (captures === 1 ? "une prise" : `${captures} prises`) : captures === 1 ? "one capture" : `${captures} captures`) : "",
  ].filter(Boolean).join(", ");
  const next = checks
    ? L("Commence par les échecs.", "Start with the checks.")
    : captures === 1
      ? L("Gagne-t-elle quelque chose ?", "Does it win anything?")
      : L("Laquelle gagne quelque chose ?", "Which one wins anything?");
  return fr ? `Fais ta tournée : ${counts}. ${next}` : `Do your rounds: ${counts}. ${next}`;
}

/** True if an opposing piece can be taken with a net gain by `me` (full exchange evaluated). */
function hasVulnerableTarget(chess: Chess, me: Color): boolean {
  const opponent = me === "w" ? "b" : "w";
  return SQUARES.some((square) => {
    const piece = chess.get(square);
    if (!piece || piece.color !== opponent || piece.type === "k") return false;
    const attackers = chess.attackers(square, me);
    return attackers.length > 0 && exchangeGain(PIECE_VALUES[piece.type], squareValues(chess, attackers), squareValues(chess, chess.attackers(square, opponent))) > 0;
  });
}

/** `uci`: the reply's arrow on the board (none for « Nothing immediate »). */
/** Keys of the answers, in the displayed order. */
export const ANSWER_KEYS = ["A", "B", "C", "D"];

export type OpponentChoice = {
  text: string; correct: boolean; uci?: string;
  /** « Where is their weakness? »: the square of the cited piece, circled on the board. */ square?: string;
  /** « Nothing immediate » only: what Galahad says and the board shows when this very answer is picked (otherwise the question's own). */
  revealed?: string; reveal?: OpponentReveal | null;
};

export type ThreatKind = "mate" | "capture" | "calm";

/** What the board shows after a wrong answer: the threatening move, or attackers and defenders of the piece that is in no danger. */
export type OpponentReveal = { uci: string } | { square: Square; attackerSquares: Square[]; defenderSquares: Square[] };

/** `confirmed`: what Galahad answers to the right answer; `revealed`, to a wrong one (the threat, then what is needed to see it alone next time). */
export type OpponentQuestion = { kind: ThreatKind; choices: OpponentChoice[]; revealed: string; confirmed: string; reveal: OpponentReveal };

/**
 * At most three answers are shown on the board (A, B, C); the fourth is « the other one » (« ? »), right when the true
 * answer is the one left out.
 */
export function withOtherAnswer(choices: OpponentChoice[], text: string): OpponentChoice[] {
  return [...choices.slice(0, 3), { text, correct: choices.slice(3).some((choice) => choice.correct) }];
}

const capitalize = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`;

/** « une fois », « deux fois »…; « once », « twice »… */
const times = (count: number) => inFrench()
  ? `${["aucune", "une", "deux", "trois", "quatre"][count] ?? count} fois`
  : ["never", "once", "twice", "three times", "four times"][count] ?? `${count} times`;

/** « un seul défenseur », « deux attaquants »… */
const counted = (count: number, fr: string, en: string) => inFrench()
  ? count === 1 ? `un seul ${fr}` : `${["aucun", "un", "deux", "trois", "quatre"][count] ?? count} ${fr}s`
  : count === 1 ? `only one ${en}` : `${["no", "one", "two", "three", "four"][count] ?? count} ${en}s`;

/** The reason for the threat, to see it alone next time: no defender, cheaper attacker, or the count of attackers and defenders. */
function threatReason(chess: Chess, threat: Move): string | null {
  if (!threat.captured || threat.captured === "k") return null;
  const me = chess.turn();
  const opponent = me === "w" ? "b" : "w";
  const target = describePiece(threat.captured, threat.to);
  const attackers = chess.attackers(threat.to, opponent).length;
  const defenders = chess.attackers(threat.to, me).length;
  if (!defenders) return L(`${capitalize(target)} n’a aucun défenseur.`, `${capitalize(target)} has no defender.`);
  if (PIECE_VALUES[threat.piece] < PIECE_VALUES[threat.captured]) {
    const attacker = inFrench() ? `${PIECE_POSSESSIVES[threat.piece].replace(/^t/, "s")} ${PIECE_NAMES[threat.piece]}` : `their ${PIECE_NAMES[threat.piece]}`;
    return L(`${capitalize(attacker)} vaut moins que ${target} : l’échange lui profite.`, `${capitalize(attacker)} is worth less than ${target}: the trade favours them.`);
  }
  const tally = `${counted(attackers, "attaquant", "attacker")}, ${counted(defenders, "défenseur", "defender")}`;
  if (attackers > defenders) return L(`Compte sur ${threat.to} : ${tally}.`, `Count on ${threat.to}: ${tally}.`);
  return null;
}

/** Why the wrong answer « Take <piece> » gains nothing: the piece is enough defended, or the attackers are worth more than it. */
function harmlessAnswer(chess: Chess, square: Square, attackerSquares: Square[], defenderSquares: Square[]): { revealed: string; reveal: OpponentReveal } {
  const type = chess.get(square)!.type;
  const piece = describePiece(type, square);
  const feminine = PIECE_POSSESSIVES[type] === "ta";
  const [attacked, defended] = [attackerSquares.length, defenderSquares.length];
  const action = L("prendre", "taking");
  const revealed = defended >= attacked
    ? L(`Non : ${action} ${piece} ne lui rapporterait rien. ${capitalize(piece)} est attaqué${feminine ? "e" : ""} ${times(attacked)} et défendu${feminine ? "e" : ""} ${times(defended)}.`, `No: ${action} ${piece} would gain them nothing. It is attacked ${times(attacked)} and defended ${times(defended)}.`)
    : L(`Non : ${action} ${piece} lui coûterait plus qu’il n’y gagnerait.`, `No: ${action} ${piece} would cost them more than they gain.`);
  return { revealed, reveal: { square, attackerSquares, defenderSquares } };
}

/** Net gain of the capture `move`, the exchange being replayed in legal moves: pins and batteries count, and each side may stop. */
function captureGain(chess: Chess, move: Move): number {
  chess.move({ from: move.from, to: move.to, promotion: move.promotion });
  const replies = chess.moves({ verbose: true }).filter((reply) => reply.to === move.to && reply.captured);
  const cheapest = replies.sort((first, second) => PIECE_VALUES[first.piece] - PIECE_VALUES[second.piece])[0];
  const lost = cheapest ? Math.max(0, captureGain(chess, cheapest)) : 0;
  chess.undo();
  return PIECE_VALUES[move.captured!] - lost;
}

/**
 * Fallback wrong answers, when too few pieces are attacked: calm opponent moves that make sense, drawn at random.
 * First those that attack a piece of the player (excluding `avoid`: the real threat and the pieces already offered), the most expensive first;
 * failing that, moves of active pieces towards the centre. A move that leaves the piece en prise, a wandering king, an edge pawn are only offered last.
 * Checks, promotions and double attacks are discarded: they could be the real threat, which the question cannot read.
 */
function quietDecoys(chess: Chess, board: Chess, count: number, random: () => number, avoid: Set<Square>): OpponentChoice[] {
  const opponent = board.turn();
  const me = chess.turn();
  const plans = board.moves({ verbose: true })
    .filter((move) => !move.captured && !/^O|[+#=]/.test(move.san))
    .map((move) => {
      const already = SQUARES.filter((square) => board.attackers(square, opponent).includes(move.from));
      board.move({ from: move.from, to: move.to });
      const exposed = board.attackers(move.to, me).length > 0;
      // Pieces of the player that this move attacks and that it was not already attacking.
      const targets = SQUARES.filter((square) => {
        const piece = chess.get(square);
        return piece?.color === me && piece.type !== "k" && !avoid.has(square) && !already.includes(square) && board.attackers(square, opponent).includes(move.to);
      });
      // Attacking a piece is not yet a threat: nothing is taken right now (the question is what they would play at once).
      const note = targets[0] ? { revealed: L(`Non : attaquer ${describePiece(chess.get(targets[0])!.type, targets[0])} ne prend rien tout de suite. Rien n’est menacé pour l’instant.`, `No: attacking ${describePiece(chess.get(targets[0])!.type, targets[0])} takes nothing yet. Nothing is threatened right now.`), reveal: null } : null;
      board.undo();
      const file = move.to.charCodeAt(0) - 97;
      const rank = Number(move.to[1]) - 1;
      const centrality = 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
      const targetValue = targets[0] ? Math.max(...targets.map((square) => PIECE_VALUES[chess.get(square)!.type])) : 0;
      // The higher the score, the more sense the move makes; chance separates the close ones.
      // Without a target, a king or rook move, or a light piece thrown to the edge, makes no sense: as a last resort only.
      const pointless = move.piece === "k" || move.piece === "r" || (move.piece !== "p" && /^[ah]|[18]$/.test(move.to));
      const score = targets.length
        ? 20 + targetValue + random() * 3
        : (move.piece === "k" ? -4 : move.piece === "p" ? 0 : 2) + centrality * 1.2 + random() * 2 - (pointless ? 50 : 0);
      return { move, targets, note, score: score - (exposed ? 100 : 0) };
    })
    .filter((plan) => plan.targets.length < 2)
    .sort((first, second) => second.score - first.score)
    .map(({ move, targets, note }) => ({
      ...note,
      text: targets[0]
        ? `${L("Attaquer", "Attack")} ${describePiece(chess.get(targets[0])!.type, targets[0])}`
        : L(`${move.piece === "p" ? "Avancer" : "Amener"} ${PIECE_POSSESSIVES[move.piece].replace(/^t/, "s")} ${PIECE_NAMES[move.piece]} en ${move.to}`, `${move.piece === "p" ? "Advance" : "Bring"} their ${PIECE_NAMES[move.piece]} to ${move.to}`),
      correct: false,
      uci: `${move.from}${move.to}`,
    }));
  const distinct = plans.filter((plan, index) => plans.findIndex((other) => other.text === plan.text) === index);
  // A different piece per answer as long as possible.
  const varied = distinct.filter((plan, index) => distinct.findIndex((other) => other.uci.slice(0, 2) === plan.uci.slice(0, 2)) === index);
  return [...new Set([...varied, ...distinct])].slice(0, count);
}

/**
 * « What does the opponent want? »: what they would play if the player passed their turn, among the mate in one and the winning captures.
 * If they have neither while attacking a piece, « Nothing immediate » is the right answer: the question alone does not give away the threat.
 * Always four answers. null if they attack nothing, if the player is in check (the threat is then obvious) or if the opponent has too few moves to offer four.
 * `hideTruth`: the true move has no arrow, three decoys do; the right answer is then the last one (« Another move »), or the true move played on the board.
 */
export function opponentQuestion(fen: string, random = Math.random, hideTruth = false): OpponentQuestion | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheck() || chess.isGameOver()) return null;
    const me = chess.turn();
    const opponent = me === "w" ? "b" : "w";
    const board = withTurn(fen, opponent);
    const moves = board.moves({ verbose: true });
    const mate = moves.find((move) => move.san.endsWith("#"));
    const captures = moves
      .filter((move) => move.captured)
      .map((move) => ({ move, gain: captureGain(board, move) }))
      // With equal gain, the most natural capture: that of the cheapest piece.
      .sort((first, second) => second.gain - first.gain || PIECE_VALUES[first.move.piece] - PIECE_VALUES[second.move.piece]);
    const gains = captures.filter((item) => item.gain > 0);
    const top = gains[0]?.move;
    const calm = !mate && !top;
    const hidden = hideTruth && !calm;

    const threatened = new Set(gains.map((item) => item.move.to));
    // The other answers are wrong: pieces of the player that the opponent attacks in vain, then their calm moves. A piece they do not attack would have no arrow.
    const room = calm || hidden ? 3 : 2;
    const safe = SQUARES
      .filter((square) => chess.get(square)?.color === me && chess.get(square)?.type !== "k" && !threatened.has(square) && chess.attackers(square, opponent).length > 0)
      // Not always the same pieces from one display to the next: all are good decoys.
      .map((square) => ({ square, order: random() })).sort((first, second) => first.order - second.order).map((item) => item.square)
      .slice(0, room);
    if (calm && !safe.length) return null;

    // If several pieces can take, the arrow starts from the best capture; with no legal capture (pinned attacker), from the cheapest attacker.
    const arrowTo = (square: Square) => {
      const from = captures.find((item) => item.move.to === square)?.move.from ?? chess.attackers(square, opponent).sort((first, second) => PIECE_VALUES[chess.get(first)!.type] - PIECE_VALUES[chess.get(second)!.type])[0];
      return `${from}${square}`;
    };
    const decoys = [...safe.map((square) => ({ text: `${L("Prendre", "Take")} ${describePiece(chess.get(square)!.type, square)}`, correct: false, uci: arrowTo(square), ...harmlessAnswer(chess, square, chess.attackers(square, opponent), chess.attackers(square, me)) })), ...quietDecoys(chess, board, room - safe.length, random, new Set([...threatened, ...safe]))];
    const truth = mate ? { text: L("Te mater en un coup", "Checkmate you in one move"), correct: true, uci: `${mate.from}${mate.to}` } : top ? { text: `${L("Prendre", "Take")} ${describePiece(top.captured!, top.to)}`, correct: true, uci: `${top.from}${top.to}` } : null;
    const shuffled = [...(truth && !hidden ? [truth] : []), ...decoys].map((choice) => ({ choice, order: random() })).sort((first, second) => first.order - second.order).map((item) => item.choice);
    const choices: OpponentChoice[] = [...shuffled, hidden ? { text: L("Un autre coup", "Another move"), correct: true } : { text: L("Rien d’immédiat", "Nothing immediate"), correct: calm }];
    if (choices.length < 4) return hidden ? opponentQuestion(fen, random) : null;
    if (calm) {
      // A quiet move that attacks nothing: no piece to show, the answer is simply that nothing is threatened.
      for (const choice of choices) {
        if (!choice.correct && !choice.revealed) { choice.revealed = L("Non : ce coup ne menace rien. Il n’y a rien d’immédiat.", "No: that move threatens nothing. There is nothing immediate."); choice.reveal = null; }
      }
      const type = chess.get(safe[0])!.type;
      const safePiece = describePiece(type, safe[0]);
      const reveal = { square: safe[0], attackerSquares: chess.attackers(safe[0], opponent), defenderSquares: chess.attackers(safe[0], me) };
      const [attacked, defended] = [reveal.attackerSquares.length, reveal.defenderSquares.length];
      const feminine = PIECE_POSSESSIVES[type] === "ta";
      // The count is stated only if it is enough to reassure; otherwise, it is the value of the attackers that protects the piece.
      const revealed = defended >= attacked
        ? L(`Non : ${safePiece} est attaqué${feminine ? "e" : ""} ${times(attacked)} et défendu${feminine ? "e" : ""} ${times(defended)}. ${feminine ? "Elle" : "Il"} ne risque rien.`, `No: ${safePiece} is attacked ${times(attacked)} and defended ${times(defended)}. It is in no danger.`)
        : L(`Non : ${safePiece} ne risque rien. Le prendre lui coûterait plus qu’il n’y gagne.`, `No: ${safePiece} is in no danger. Taking it would cost them more than they gain.`);
      return { kind: "calm", choices, revealed, confirmed: L("Oui, rien d’immédiat : tu as les mains libres.", "Yes, nothing immediate: your hands are free."), reveal };
    }
    const threat = mate ?? top;
    const reason = mate ? null : threatReason(chess, threat);
    return {
      kind: mate ? "mate" : "capture",
      choices,
      reveal: { uci: `${threat.from}${threat.to}` },
      revealed: `${L(`Non : il menace ${threat.san}.`, `No: they are threatening ${threat.san}.`)}${reason ? ` ${reason}` : ""}`,
      confirmed: mate
        ? L(`Oui : il menace ${threat.san}.`, `Yes: they are threatening ${threat.san}.`)
        : vary(fen, [
          L(`Oui : il menace ${threat.san}.`, `Yes: they are threatening ${threat.san}.`),
          L(`Exact, il vise ${threat.san}.`, `Right, they are eyeing ${threat.san}.`),
        ]),
    };
  } catch {
    return null;
  }
}

/** `confirmed` / `revealed`: what Galahad answers to the right / to a wrong answer; `square`: the weak piece. */
export type WeaknessQuestion = { choices: OpponentChoice[]; confirmed: string; revealed: string; square: Square };

/** « sa tour a8 », « their rook a8 ». */
const theirPiece = (type: keyof typeof PIECE_NAMES, square: Square) => inFrench() ? `${PIECE_POSSESSIVES[type].replace(/^t/, "s")} ${PIECE_NAMES[type]} ${square}` : `their ${PIECE_NAMES[type]} ${square}`;

/**
 * Mirror question of « What would the opponent do? », when nothing threatens the player: « Where is their weakness? ».
 * The right answer is the only opposing piece the player can take with a gain (exchange replayed in legal moves) and the one
 * the best move targets: otherwise the question would mislead towards a capture that is not the solution. The decoys: first the pieces
 * that are attacked but sufficiently defended, then the pieces without a defender that nothing attacks, then the most expensive. null if the position does not lend itself to it.
 */
export function weaknessQuestion(fen: string, bestUci: string | undefined, random = Math.random): WeaknessQuestion | null {
  try {
    const chess = new Chess(fen);
    if (!bestUci || chess.isCheck() || chess.isGameOver()) return null;
    const me = chess.turn();
    const opponent = me === "w" ? "b" : "w";
    const board = withTurn(fen, opponent);
    if (board.moves({ verbose: true }).some((move) => move.san.endsWith("#") || (move.captured && captureGain(board, move) > 0))) return null;
    const gains = new Map<Square, number>();
    for (const move of chess.moves({ verbose: true })) {
      if (move.captured && !move.flags.includes("e")) gains.set(move.to, Math.max(gains.get(move.to) ?? -Infinity, captureGain(chess, move)));
    }
    const weak = [...gains].filter(([, gain]) => gain > 0).map(([square]) => square);
    const target = bestUci.slice(2, 4) as Square;
    if (weak.length !== 1 || weak[0] !== target) return null;

    const pieces = SQUARES.filter((square) => square !== target && chess.get(square)?.color === opponent && chess.get(square)?.type !== "k");
    const rank = (square: Square) => gains.has(square) ? 0 : chess.attackers(square, opponent).length === 0 ? 1 : 2;
    const decoys = pieces
      .sort((first, second) => rank(first) - rank(second) || PIECE_VALUES[chess.get(second)!.type] - PIECE_VALUES[chess.get(first)!.type])
      .slice(0, 3);
    if (decoys.length < 3) return null;
    const label = (square: Square) => capitalize(theirPiece(chess.get(square)!.type, square));
    const shuffled = [{ text: label(target), correct: true, square: target }, ...decoys.map((square) => ({ text: label(square), correct: false, square }))]
      .map((choice) => ({ choice, order: random() }))
      .sort((first, second) => first.order - second.order)
      .map((item) => item.choice);
    const choices = withOtherAnswer(shuffled, L("Une autre pièce", "Another piece"));

    // What is needed to see it alone next time: no defender, cheaper attacker, or the count.
    const type = chess.get(target)!.type;
    const named = theirPiece(type, target);
    const attackers = chess.attackers(target, me);
    const defenders = chess.attackers(target, opponent).length;
    const cheapest = attackers.map((square) => chess.get(square)!.type).sort((first, second) => PIECE_VALUES[first] - PIECE_VALUES[second])[0];
    const reason = !defenders
      ? L(`${capitalize(named)} n’a aucun défenseur.`, `${capitalize(named)} has no defender.`)
      : PIECE_VALUES[cheapest] < PIECE_VALUES[type]
        ? L(`${capitalize(pieceName(cheapest))} vaut moins que ${named} : l’échange te profite.`, `${capitalize(pieceName(cheapest))} is worth less than ${named}: the trade favours you.`)
        : L(`Compte sur ${target} : ${counted(attackers.length, "attaquant", "attacker")}, ${counted(defenders, "défenseur", "defender")}.`, `Count on ${target}: ${counted(attackers.length, "attacker", "attacker")}, ${counted(defenders, "defender", "defender")}.`);
    return {
      choices,
      square: target,
      confirmed: L(`Oui. ${reason} À toi de jouer.`, `Yes. ${reason} Your move.`),
      revealed: L(`Non : regarde ${named}. ${reason}`, `No: look at ${named}. ${reason}`),
    };
  } catch {
    return null;
  }
}

/** The question's position: opponent on the move, no en passant (the player « passes their turn »). */
export function opponentTurnFen(fen: string): string {
  const fields = fen.split(" ");
  fields[1] = fields[1] === "w" ? "b" : "w";
  fields[3] = "-";
  return fields.join(" ");
}

/** Galahad's reminder when the opponent carries out the question's threat; null if the move played ruled it out, for example by moving the targeted piece. */
export function ignoredThreatLine({ reveal }: OpponentQuestion, answeredRight: boolean, fenBefore: string, candidateFen: string, replyUci: string): string | null {
  if (!("uci" in reveal) || reveal.uci !== replyUci) return null;
  const square = replyUci.slice(2, 4) as Square;
  const [before, after] = [fenBefore, candidateFen].map((fen) => new Chess(fen).get(square));
  if (before?.type !== after?.type || before?.color !== after?.color) return null;
  return answeredRight ? L("Tu l’avais pourtant vu.", "And yet you had spotted it.") : L("Je te l’avais dit.", "I told you so.");
}

/** The question as an exercise poses it: only one quiet position in three, chosen according to the position, otherwise « Nothing immediate » would be the right answer one time in two. */
export function exerciseQuestion(fen: string, random = Math.random): OpponentQuestion | null {
  // Four times in ten, drawn at each exercise: the true move is not drawn and the right answer is « the other one » (« ? »), otherwise « ? » would always be wrong outside a quiet position.
  const question = opponentQuestion(fen, random, random() < 0.4);
  return question?.kind === "calm" && vary(fen, ["ask", "skip", "skip"]) === "skip" ? null : question;
}
