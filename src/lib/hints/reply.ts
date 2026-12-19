/** Explanation of the opponent's reply and positional flaws. */
import { Chess, type Color, type Move, type Square } from "chess.js";
import { deflectionText, lineDeflection } from "../deflection";
import { legalCapturesOn } from "../legalMoves";
import { definite, exchangeGain, feminine, finding, type Finding, HARMLESS_GAP_CP, inFrench, isDefended, L, materialOf, noThreatFallback, parseUci, pick, PIECE_ARTICLES, PIECE_NAMES, PIECE_POSSESSIVES, PIECE_VALUES, piecesAlongRay, replayLine, type ReplyContext, SQUARES, squareValues, threatVerbs, withTurn } from "./core";
import { declinedCapture, deflectionWeight, lineFollowUp, passedPawns } from "./line";
import { type ThreatMark } from "./marks";
import { describeThreatFindings, describeThreats, findingWeight, rankFindings } from "./rejected";
import { lineContinuation } from "./solution";

/** Engine scores (centipawns, player's point of view) of the move played and of the best move, to quantify the difference. */
export type ScoreComparison = { playedCp: number; bestCp: number };

export const formatPawns = (cp: number) => `${cp < 0 ? "−" : cp > 0 ? "+" : ""}${(Math.abs(cp) / 100).toFixed(2)}`;

/** Verbal scale of an evaluation (centipawns from the player's point of view): what a human retains from a score. */
const POSITION_BANDS = [
  { from: 300, fr: "gagnante", en: "winning" },
  { from: 100, fr: "meilleure", en: "better" },
  { from: 40, fr: "un peu meilleure", en: "slightly better" },
  { from: -40, fr: "égale", en: "equal" },
  { from: -100, fr: "un peu moins bonne", en: "slightly worse" },
  { from: -300, fr: "moins bonne", en: "worse" },
  { from: -Infinity, fr: "perdue", en: "lost" },
] as const;

/** Number of scale notches lost from which the position “swings” rather than “becomes” worse. */
const BIG_SWING_BANDS = 3;

const bandIndex = (cp: number) => POSITION_BANDS.findIndex((band) => cp >= band.from);

/** Notches of the verbal scale lost between the best move and the move played (0 if the position stays in the same notch). */
export const bandsLost = (scores: ScoreComparison) => Math.max(0, bandIndex(scores.playedCp) - bandIndex(scores.bestCp));

/** Quality of the position in one word (“equal”, “slightly worse”…), in the active language. */
export const positionWord = (cp: number) => L(POSITION_BANDS[bandIndex(cp)].fr, POSITION_BANDS[bandIndex(cp)].en);

/** Last line of a refused move, without figures: beginning of the sentences of `scoreSentence` (the panel recognises them to display them apart). */
export const SCORE_SENTENCE_START = "Avec le meilleur coup|Le meilleur coup|With the best move|The best move";

/** What the move changes in the evaluation, in words: we no longer compare two numbers but two states of the position. */
export function scoreSentence(scores: ScoreComparison): string {
  const played = positionWord(scores.playedCp);
  const best = positionWord(scores.bestCp);
  const seed = `${scores.playedCp}:${scores.bestCp}`;
  if (bandIndex(scores.playedCp) === bandIndex(scores.bestCp)) return pick("score-same", [
    L(`Le meilleur coup faisait un peu mieux, mais ta position reste ${played}.`, `The best move did slightly better, but your position stays ${played}.`),
    L(`Le meilleur coup était un peu plus précis, mais ta position reste ${played}.`, `The best move was a little more precise, but your position stays ${played}.`),
  ], seed);
  // Severity is said in the verb: one notch lost “becomes”, three notches or more (winning → equal, equal → lost…) “swings”.
  const swing = bandsLost(scores) >= BIG_SWING_BANDS;
  const becomes = swing ? L("bascule et devient", "flips and becomes") : L("devient", "becomes");
  // The best move did not leave a good position (“the best move gave a slightly worse position” reads as if it were a bad move):
  // we say that the position was already below equal, and that the best move only limited the damage.
  if (scores.bestCp < POSITION_BANDS[3].from) return pick("score-shift-behind", [
    L(`Avec le meilleur coup, ta position restait ${best}. Ici, elle ${becomes} ${played}.`, `With the best move, your position would have stayed ${best}. Here it ${becomes} ${played}.`),
    L(`Le meilleur coup limitait les dégâts : ta position restait ${best}. Ici, elle ${becomes} ${played}.`, `The best move limited the damage: your position stayed ${best}. Here it ${becomes} ${played}.`),
  ], seed);
  return pick("score-shift", [
    L(`Avec le meilleur coup, ta position pouvait être ${best}. Ici, elle ${becomes} ${played}.`, `With the best move, your position could be ${best}. Here it ${becomes} ${played}.`),
    L(`Le meilleur coup donnait une position ${best}. Là, elle ${becomes} ${played}.`, `The best move would have left your position ${best}. Here it ${becomes} ${played}.`),
    L(`Le meilleur coup laissait ta position ${best}. Ici, elle ${becomes} ${played}.`, `The best move left your position ${best}. Here it ${becomes} ${played}.`),
  ], seed);
}

/** Engine reply in a line that was not refused: without a threat, nothing says the position is worse. */
export function lineReplyExplanation(candidateFen: string, replyUci: string, pv?: string[], playerCaptured?: string): string | null {
  return replyExplanation(candidateFen, replyUci, pv, undefined, playerCaptured)?.replace(noThreatFallback(), L("c'est sa meilleure réponse, sans menace immédiate", "it is their best reply, with no immediate threat")) ?? null;
}

/** Equal exchange: the reply (`pv[0]`) takes a piece that the player immediately recaptures (`pv[1]`) at equal value; null otherwise. */
export function evenTrade(candidateFen: string, pv: string[]): { recapture: string } | null {
  const [reply, answer] = replayLine(candidateFen, pv.slice(0, 2)) ?? [];
  if (!reply?.captured || !answer?.captured || answer.to !== reply.to) return null;
  return PIECE_VALUES[reply.captured] === PIECE_VALUES[answer.captured] ? { recapture: answer.san } : null;
}

/** `playerCaptured`: piece that the player's move has just taken (chess.js type), subtracted from the loss announced in the line (exchange). */
/**
 * What the reply prepares according to the engine line, when it threatens nothing right away: its next move, or the one after if the first is a check,
 * since your reply is almost forced there and the line stays credible. Only attacks on pieces count, a plan that targets nothing cannot be explained.
 */
export function replyPlan(candidateFen: string, pv?: string[]): string | null {
  const line = replayLine(candidateFen, (pv ?? []).slice(0, 5));
  if (!line || line.length < 3) return null;
  const next = line[2];
  const now = new Chess(line[0].after);
  // A piece that your line brings there later is not there yet: nobody prepares anything against it.
  const inPlace = (aim: string) => [...aim.replace(/, (?:cloué|pinned)[^,]*/, "").matchAll(/\b(?:en|pion|cavalier|fou|tour|dame|roi|adverse|passé|pawn|knight|bishop|rook|queen|king) ([a-h][1-8])\b/g)].every(([, square]) => now.get(square as Square)?.color === line[1].color);
  for (const played of next.san.includes("+") ? [next, line[4]] : [next]) {
    if (!played || played.captured) continue;
    const position = new Chess(played.after);
    const texts = rankFindings(describeThreatFindings(position, played.to, played.color)).filter((item) => item.weight >= 3).map((item) => item.text);
    const aim = texts.map((text) => /(?: qui attaque|, attacking) (.+)$/.exec(text)?.[1] ?? /^(?:menace|threatens) (.+)$/.exec(text)?.[1]).find((target) => target && inPlace(target));
    if (aim) return L(`Il prépare ${played === next ? next.san : `${next.san} puis ${played.san}`}, qui attaque ${aim}.`, `They prepare ${played === next ? next.san : `${next.san} then ${played.san}`}, attacking ${aim}.`);
  }
  return null;
}

export const FILES = "abcdefgh";

/** Beyond that, a piece is not hampered at all. A knight on the edge never exceeds four squares, hence its separate limit; a queen hampered by its own pieces is still a queen, we do not talk about it. */
const CRAMPED = { n: 2, b: 3, r: 3 } as const;

const HOME_MINORS = { w: { b1: "n", g1: "n", c1: "b", f1: "b" }, b: { b8: "n", g8: "n", c8: "b", f8: "b" } } as const;

const pawnSquares = (chess: Chess, color: Color) => SQUARES.filter((square) => { const piece = chess.get(square); return piece?.type === "p" && piece.color === color; });

const isolatedPawns = (chess: Chess, color: Color) => {
  const pawns = pawnSquares(chess, color);
  const files = new Set(pawns.map((square) => square[0]));
  return pawns.filter((square) => ![-1, 1].some((step) => files.has(FILES[FILES.indexOf(square[0]) + step])));
};

const doubledFiles = (chess: Chess, color: Color) => {
  const files = pawnSquares(chess, color).map((square) => square[0]);
  return [...new Set(files.filter((file, index) => files.indexOf(file) !== index))];
};

/** What the pawn recapture (`pv[1]`) damages in the player's position: doubled pawns, a king with no pawn in front of it; null otherwise. `pv[0]` must be a capture. */
function recaptureDamage(fen: string, pv: string[]): string | null {
  const [reply, answer] = replayLine(fen, pv.slice(0, 2)) ?? [];
  if (!reply?.captured || !answer?.captured || answer.piece !== "p") return null;
  const { color, from, to } = answer;
  const before = new Chess(answer.before);
  const after = new Chess(answer.after);
  const doubled = doubledFiles(after, color).includes(to[0]) && !doubledFiles(before, color).includes(to[0]);
  const [king] = after.findPiece({ type: "k", color });
  const attackers = after.board().flat().filter((piece) => piece && piece.color !== color && piece.type !== "p" && piece.type !== "k").length;
  const exposed = attackers >= 3
    && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(king[0])) <= 1
    && Math.abs(Number(from[1]) - Number(king[1])) <= 2
    && !pawnSquares(after, color).some((square) => square[0] === from[0]);
  const harm = [doubled ? L(`tes pions se doublent sur la colonne ${to[0]}`, `your pawns become doubled on the ${to[0]}-file`) : null, exposed ? L("ton roi se découvre", "your king is exposed") : null].filter(Boolean);
  return harm.length ? harm.join(L(" et ", " and ")) : null;
}

/** Squares the piece can still reach, as if its side had the move. */
const reach = (fen: string, square: Square, color: Color) => new Chess(`${fen.split(" ")[0]} ${color} - - 0 1`, { skipValidation: true }).moves({ square, verbose: true }).length;

export type DefectKind = "passed" | "king" | "pawns" | "bishops" | "squares" | "pieces";

export type PositionalDefect = { kind: DefectKind; text: string };

/** With no flaw to name, Galahad stays quiet rather than inventing a reason. */
const butDamage = (damage: string | null | undefined) => (damage ? `${L(", mais ", ", but ")}${damage}` : "");

/** A pawn of `color` can still come and attack `square`: it is on a neighbouring file and not yet level with it. */
export function pawnCanChase(chess: Chess, square: string, color: Color): boolean {
  return SQUARES.some((from) => {
    const piece = chess.get(from);
    return piece?.type === "p" && piece.color === color && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(square[0])) === 1 && (color === "w" ? from[1] < square[1] : from[1] > square[1]);
  });
}

/** A bishop goes against a knight, the other side keeps both of theirs, and the best move did not lead there. */
function bishopPairGiven(played: Move, line: Move[], best: Move | undefined): boolean {
  const [first, second] = line;
  const taken = played.piece === "b" && played.captured === "n" && first?.to === played.to && first.captured;
  const lost = first?.piece === "n" && first.captured === "b" && second?.to === first.to && second.captured;
  const settled = taken ? first : lost ? second : null;
  if (!settled) return false;
  if (best && (taken ? best.piece === "b" && best.captured === "n" : replayLine(best.after, [first.lan])?.[0].captured === "b")) return false;
  const bishops = (fen: string, side: Color) => { const chess = new Chess(fen); return SQUARES.filter((square) => { const piece = chess.get(square); return piece?.type === "b" && piece.color === side; }).length; };
  const rival: Color = played.color === "w" ? "b" : "w";
  return bishops(played.before, played.color) === 2 && bishops(settled.after, played.color) === 1 && bishops(settled.after, rival) === 2;
}

/** The file of an opposing rook empties of its pawns, and the best move kept it closed. */
function openedFile(played: Move, line: Move[], before: Chess, instead: Chess | null): string | null {
  const settled = new Chess(played.captured && line[0]?.to === played.to ? line[0].after : played.after);
  const hasPawn = (chess: Chess, file: string) => SQUARES.some((square) => square[0] === file && chess.get(square)?.type === "p");
  const rooks = SQUARES.filter((square) => settled.get(square)?.type === "r");
  const square = rooks.find((rook) => settled.get(rook)?.color !== played.color && hasPawn(before, rook[0]) && !hasPawn(settled, rook[0]) && (!instead || hasPawn(instead, rook[0])) && !rooks.some((other) => other[0] === rook[0] && settled.get(other)?.color === played.color));
  return square ? L(`tu ouvres la colonne ${square[0]} à sa tour ${square}`, `you open the ${square[0]}-file for their rook ${square}`) : null;
}

/** The pawn pushed was the last one able to drive a knight off this square, and the line installs it there. */
function knightOutpost(played: Move, line: Move[], before: Chess, now: Chess, instead: Chess | null): string | null {
  if (played.piece !== "p") return null;
  const { color } = played;
  const canChase = (chess: Chess, square: string) => pawnCanChase(chess, square, color);
  const camp = color === "w" ? "345" : "456";
  const step = line.find((move, index) => index % 2 === 0 && move.piece === "n" && camp.includes(move.to[1]) && canChase(before, move.to) && !canChase(now, move.to) && (!instead || canChase(instead, move.to)) && !line.slice(index + 1).some((next) => next.to === move.to || next.from === move.to));
  return step ? L(`plus aucun pion ne peut chasser son cavalier de ${step.to}`, `no pawn can drive their knight away from ${step.to} any more`) : null;
}

/**
 * What your move damages when no piece is targeted. The engine does not say why it prefers a move: we therefore name only a flaw that your move creates and that the best one does not have,
 * never what the best move would have done.
 */
export function positionalDamage(fenBefore: string, playedUci: string, bestUci: string | undefined, pv?: string[]): string | null {
  return positionalDefect(fenBefore, playedUci, bestUci, pv)?.text ?? null;
}

/** The same flaw with its family, to spot what recurs from one move to the next. */
export function positionalDefect(fenBefore: string, playedUci: string, bestUci: string | undefined, pv?: string[]): PositionalDefect | null {
  const played = replayLine(fenBefore, [playedUci])?.[0];
  if (!played) return null;
  const best = bestUci ? replayLine(fenBefore, [bestUci])?.[0] : undefined;
  const { color } = played;
  const rival: Color = color === "w" ? "b" : "w";
  const before = new Chess(fenBefore);
  const now = new Chess(played.after);
  const instead = best ? new Chess(best.after) : null;
  const rivalQueen = SQUARES.some((square) => { const piece = now.get(square); return piece?.type === "q" && piece.color === rival; });

  const line = replayLine(played.after, (pv ?? []).slice(0, 7)) ?? [];
  for (const square of passedPawns(played.after, rival)) {
    let at: string = square;
    let pushes = 0;
    for (const step of line) if (step.piece === "p" && step.from === at) { at = step.to; pushes += 1; }
    if (pushes >= 2) return { kind: "passed", text: L(`son pion passé ${square} file vers la promotion`, `their passed pawn ${square} is racing towards promotion`) };
  }

  if (rivalQueen) {
    const rights = (fen: string) => fen.split(" ")[2].replace(color === "w" ? /[^KQ]/g : /[^kq]/g, "").toUpperCase();
    const had = rights(fenBefore);
    const kept = rights(played.after);
    const bestKeeps = !best || best.san.startsWith("O-O") || rights(best.after).length === had.length;
    if (kept.length < had.length && !played.san.startsWith("O-O") && bestKeeps) return { kind: "king", text: kept ? L(`tu renonces au ${kept === "K" ? "grand" : "petit"} roque`, `you give up castling ${kept === "K" ? "queenside" : "kingside"}`) : L("ton roi ne pourra plus roquer", "your king will no longer be able to castle") };
    const king = before.findPiece({ type: "k", color: color })[0];
    const covers = (move?: Move) => Boolean(king && move?.piece === "p" && !"de".includes(king[0]) && king[1] === (color === "w" ? "1" : "8") && Math.abs(FILES.indexOf(move.from[0]) - FILES.indexOf(king[0])) <= 1 && Math.abs(Number(move.from[1]) - Number(king[1])) === 1);
    if (covers(played) && !covers(best)) return { kind: "king", text: L("ce pion couvrait ton roi", "that pawn was covering your king") };
  }

  const lonely = new Set([before, ...(instead ? [instead] : [])].flatMap((chess) => isolatedPawns(chess, color).map((square) => square[0])));
  const isolated = isolatedPawns(now, color).find((square) => !lonely.has(square[0]));
  if (isolated) return { kind: "pawns", text: L(`ton pion ${isolated} se retrouve isolé`, `your pawn ${isolated} is left isolated`) };
  const stacked = new Set([before, ...(instead ? [instead] : [])].flatMap((chess) => doubledFiles(chess, color)));
  const doubled = doubledFiles(now, color).find((file) => !stacked.has(file));
  if (doubled) return { kind: "pawns", text: L(`tes pions se doublent sur la colonne ${doubled}`, `your pawns become doubled on the ${doubled}-file`) };

  if (bishopPairGiven(played, line, best)) return { kind: "bishops", text: L("tu cèdes la paire de fous", "you give up the bishop pair") };
  const weakness = knightOutpost(played, line, before, now, instead) ?? openedFile(played, line, before, instead);
  if (weakness) return { kind: "squares", text: weakness };

  const waiting = Object.entries(HOME_MINORS[color]).filter(([square, type]) => { const piece = now.get(square as Square); return piece?.color === color && piece.type === type; }).length;
  if (Number(fenBefore.split(" ")[5]) <= 12 && !played.captured && (played.piece === "n" || played.piece === "b") && !(played.from in HOME_MINORS[color]) && waiting >= 2) return { kind: "pieces", text: L("tu rejoues une pièce déjà sortie, et d'autres attendent", "you move a piece that is already out, while others are still waiting") };

  if ((played.piece === "n" || played.piece === "b" || played.piece === "r") && !played.captured && !played.san.includes("+")) {
    const left = reach(played.after, played.to, color);
    const limit = played.piece === "n" && "ah".includes(played.to[0]) ? 4 : CRAMPED[played.piece];
    if (left <= limit && left < reach(fenBefore, played.from, color)) return { kind: "pieces", text: L(`${PIECE_POSSESSIVES[played.piece]} ${PIECE_NAMES[played.piece]} ${played.to} touche peu de cases`, `${PIECE_POSSESSIVES[played.piece]} ${PIECE_NAMES[played.piece]} ${played.to} reaches few squares`) };
  }
  return null;
}

export function replyExplanation(candidateFen: string, replyUci: string, pv?: string[], scores?: ScoreComparison, playerCaptured?: string, context?: ReplyContext): string | null {
  const parts = parseUci(replyUci);
  if (!parts) return null;
  const chess = new Chess(candidateFen);
  let move;
  try {
    move = chess.move(parts);
  } catch {
    return null;
  }
  if (!move) return null;
  if (chess.isCheckmate()) return L(`Réponse : ${move.san.replace("#", "")}, échec et mat.`, `Reply: ${move.san.replace("#", "")}, checkmate.`);
  const capturing = move.captured ? L(` pour capturer ${PIECE_ARTICLES[move.captured]} ${PIECE_NAMES[move.captured]}`, ` to capture ${PIECE_ARTICLES[move.captured]} ${PIECE_NAMES[move.captured]}`) : "";
  // The move's “+” already says the check, on screen as by voice.
  const check = chess.isCheck();
  const promotion = move.promotion ? L(` en promouvant en ${PIECE_NAMES[move.promotion]}`, ` promoting to a ${PIECE_NAMES[move.promotion]}`) : "";
  const findings: Finding[] = describeThreatFindings(chess, move.to, move.color);
  // The player took at least as much on this square: the recapture is an exchange, not a piece that falls.
  const retaken = Boolean(move.captured && playerCaptured && context?.playedTo === move.to && PIECE_VALUES[playerCaptured as keyof typeof PIECE_VALUES] >= PIECE_VALUES[move.captured]);
  const reason = move.captured && !move.isEnPassant() && !retaken ? captureReason(new Chess(candidateFen), move.to, move.color, move.from) : null;
  // Without a score, the short sentence already says “to capture a knight”: that it had no defender teaches nothing more.
  const bareTake = Boolean(reason?.plain && reason.defenders === 0 && !scores);
  if (reason && !bareTake) findings.unshift(finding("capture", reason.text, Infinity));
  // Nothing striking in the reply: the real weakness may be a player's piece left en prise.
  const followUp = !findings.length && pv ? lineFollowUp(candidateFen, pv) : null;
  if (followUp) findings.push(finding("line", followUp, findingWeight(followUp)));
  // Capture with check that can be recaptured: the recapture changes everything, nobody stays en prise for all that.
  const exchangeGoesOn = Boolean(move.captured) && chess.isCheck() && legalCapturesOn(chess, move.to).length > 0;
  if (!findings.length && move.captured && !exchangeGoesOn) {
    const victimColor = move.color === "w" ? "b" : "w";
    // If the piece that has just captured can be recaptured, it no longer attacks anything after the exchange.
    const recapturable = legalCapturesOn(chess, move.to).length > 0;
    const hanging = SQUARES.flatMap((sq) => {
      const piece = chess.get(sq);
      return piece && piece.color === victimColor && piece.type !== "k" && piece.type !== "p" && sq !== move.to && chess.attackers(sq, move.color).some((from) => !(recapturable && from === move.to)) && !isDefended(chess, sq, victimColor) ? [{ type: piece.type, square: sq }] : [];
    }).sort((x, y) => PIECE_VALUES[y.type] - PIECE_VALUES[x.type])[0];
    if (hanging) findings.push(finding("hanging", `${PIECE_POSSESSIVES[hanging.type]} ${PIECE_NAMES[hanging.type]} ${hanging.square} ${L("reste en prise", "is still hanging")}`, PIECE_VALUES[hanging.type]));
  }
  // Quiet reply: a player's piece may stay attacked more often than it is defended (losing exchange).
  if (!findings.length && !exchangeGoesOn) {
    const victimColor = move.color === "w" ? "b" : "w";
    const movedPieceRecapturable = isDefended(chess, move.to, victimColor);
    // A piece that the engine does not take is not lost: taking right away probably has a flaw that we cannot name.
    const ahead = replayLine(candidateFen, context?.lineAhead ?? pv ?? []);
    const weak = SQUARES.flatMap((sq) => {
      const piece = chess.get(sq);
      if (!piece || piece.color !== victimColor || piece.type === "k") return [];
      if (ahead?.length && !ahead.some((step) => step.to === sq && step.captured)) return [];
      // The piece that has just played does not count if it can be recaptured right away.
      const attackers = chess.attackers(sq, move.color).filter((from) => from !== move.to || !movedPieceRecapturable);
      const defenders = chess.attackers(sq, victimColor);
      return attackers.length > defenders.length && exchangeGain(PIECE_VALUES[piece.type], squareValues(chess, attackers), squareValues(chess, defenders)) > 0
        ? [{ type: piece.type, square: sq, attackers: attackers.length, defenders: defenders.length }]
        : [];
    }).sort((x, y) => PIECE_VALUES[y.type] - PIECE_VALUES[x.type])[0];
    if (weak) findings.push(finding("weak", weak.defenders === 0
      ? `${PIECE_POSSESSIVES[weak.type]} ${PIECE_NAMES[weak.type]} ${weak.square} ${L("reste en prise", "is still hanging")}`
      : `${PIECE_POSSESSIVES[weak.type]} ${PIECE_NAMES[weak.type]} ${weak.square} ${L(`reste attaqué${feminine(weak.type)} ${weak.attackers} fois pour ${weak.defenders} défenseur${weak.defenders > 1 ? "s" : ""}`, `is still attacked ${weak.attackers} times with ${weak.defenders} defender${weak.defenders > 1 ? "s" : ""}`)}`, PIECE_VALUES[weak.type]));
  }
  // An isolated finding (e.g. a pawn taken) does not always explain the score gap: the rest of the line quantifies it.
  if (findings.length < 2 && pv && !context?.material) {
    const continuation = lineContinuation(candidateFen, pv, playerCaptured);
    if (continuation) findings.push(finding("line", continuation, findingWeight(continuation)));
  }
  // Capture of a defended piece: say that the material does not move, and where the score gap then comes from.
  // An overload or a removal of the defender is precisely not a simple exchange.
  const overloaded = lineDeflection(candidateFen, pv?.[0] === replyUci ? pv : [replyUci]);
  const trade = scores && pv && !playerCaptured && !reason && !overloaded ? evenTrade(candidateFen, pv) : null;
  if (trade && pv) {
    const position = new Chess(candidateFen);
    const behind = materialOf(position, move.color) - materialOf(position, move.color === "w" ? "b" : "w");
    // Damage that the best move would also suffer explains nothing.
    const bestFen = context?.before?.bestUci ? replayLine(context.before.fen, [context.before.bestUci])?.[0]?.after : undefined;
    const damage = recaptureDamage(candidateFen, pv);
    const consequence = damage && damage !== (bestFen ? recaptureDamage(bestFen, pv) : null)
      ? `${L(", mais ", ", but ")}${damage}`
      : behind > 0
        ? L(`, mais avec ${behind > 1 ? `${behind} points` : "un point"} de retard, chaque échange l’arrange`, `, but you are ${behind > 1 ? `${behind} points` : "a point"} behind and every exchange suits them`)
        : L(", simple échange. Le meilleur coup obtenait plus", ", a simple exchange. The best move got more");
    findings.push(finding("line", L(`tu reprends ${trade.recapture}${consequence}`, `you recapture ${trade.recapture}${consequence}`), 8));
  }
  // In check, the reply was forced: it foils no plan, it parries the check.
  const forced = new Chess(candidateFen).isCheck();
  const parried = forced ? null : parriedFork(candidateFen, move, chess);
  // The foiled plan is a finding like the others: everything is sorted by weight (the reason for the capture stays first).
  // Capped below the real threat on a rook (5): a hypothetical fork must not hide a piece that is attacked now.
  if (parried) findings.push(finding("foiled", parried.replace(/, (?:qui attaque|attacking) .*$/, ""), /fait mat$|checkmate$/.test(parried) ? 4.5 : Math.min(findingWeight(parried.slice(parried.search(/qui aurait fait|which would have been/))) - 3, 4.5)));
  const declined = declinedCapture(candidateFen, move);
  // If the line takes this piece further on, “he has better” would contradict itself.
  const takenLater = declined && replayLine(candidateFen, pv ?? [])?.some((step) => step.to === declined.square && step.captured);
  if (declined && !takenLater) findings.push(finding("declined", L(`il pouvait prendre ${PIECE_POSSESSIVES[declined.type]} ${PIECE_NAMES[declined.type]} ${declined.square}, mais il a mieux`, `it could have taken ${PIECE_POSSESSIVES[declined.type]} ${PIECE_NAMES[declined.type]} ${declined.square}, but it has something better`), PIECE_VALUES[declined.type] - 4.5));
  // The motif's sentence already names the piece that falls: speaking of it again would duplicate.
  const told = overloaded ? [...findings.filter((item) => !item.text.includes(` ${overloaded.blow.to}`)), finding("tactic", deflectionText(overloaded, "ton"), deflectionWeight(overloaded))] : findings;
  const threats = rankFindings(told).map((item) => item.text);
  // With the scores, the last line already says the position is worse: no fallback sentence.
  if (!threats.length && !scores && !bareTake) threats.push(noThreatFallback());
  // Beyond two reasons, the explanation becomes a slab: we keep the most important ones (already sorted).
  const shown = threats.slice(0, 2);
  const parry = forced && !move.captured && !check ? L(", qui pare l’échec", ", parrying the check") : "";
  const head = `${L("Réponse : ", "Reply: ")}${move.san}${capturing}${promotion}${parry}`;
  if (scores) {
    const seed = `${candidateFen}${replyUci}`;
    // Version displayed in the exercise panel: one line per idea, so that what is wrong shows at a glance.
    const sentence = (parts: string[]) => {
      // After a complete sentence (“simple exchange. The best move obtained more”), a semicolon no longer connects anything.
      const why = parts.map((part, index) => part.replace(/^(?:menace|threatens) /, `${pick("threat-verb", threatVerbs(), `${seed}${index}`)} `)).join(" ; ").replace(/(?<=\. [^;]*) ; (.)/, (_, letter: string) => `. ${letter.toUpperCase()}`);
      return `${why.charAt(0).toUpperCase()}${why.slice(1)}.`;
    };
    const score = scoreSentence(scores);
    // Capture of a piece that is simply outnumbered: one sentence is enough.
    if (reason?.plain && move.captured) {
      const rest = shown.slice(1);
      const victim = feminine(move.captured) ? "la" : "le";
      const why = inFrench()
        ? reason.defenders === 0 ? pick("undefended", [`Personne ne ${victim} gardait.`, `${victim === "la" ? "Elle" : "Il"} était sans défense.`, `Aucune pièce ne ${victim} protégeait.`], seed) : "Trop d’attaquants pour ses défenseurs."
        : reason.defenders === 0 ? pick("undefended", ["Nobody was guarding it.", "It was undefended.", "No piece was protecting it."], seed) : "Too many attackers for its defenders.";
      return [L(`${move.san}${promotion} : ${victim} ${PIECE_NAMES[move.captured]} tombe. ${why}`, `${move.san}${promotion}: the ${PIECE_NAMES[move.captured]} falls. ${why}`), rest.length ? sentence(rest) : null, score].filter(Boolean).join("\n");
    }
    const taken = move.captured ? L(` et ${retaken ? "reprend" : "prend"} ${PIECE_POSSESSIVES[move.captured]} ${PIECE_NAMES[move.captured]}`, ` and ${retaken ? "retake" : "take"} ${PIECE_POSSESSIVES[move.captured]} ${PIECE_NAMES[move.captured]}`) : "";
    // A threat extends the move: a single sentence, without the “He” of the reason.
    if (/^(?:menace|threatens) /.test(shown[0] ?? "") && !taken && !promotion && !parry) return [L(`Il joue ${move.san} et ${sentence(shown).slice(3)}`, `They play ${move.san}, which ${sentence(shown).slice(3)}`), score].filter(Boolean).join("\n");
    // A reply quoted alone would pass for the refutation of the move.
    const bare = !shown.length && !taken && !promotion && !parry;
    const harmless = bare && scores.bestCp - scores.playedCp <= HARMLESS_GAP_CP && !(context?.material && context.material.played < 0);
    if (harmless) return [L(`Il répond ${move.san}, sans rien menacer${check ? " d’autre" : ""}.`, `They reply ${move.san}, without threatening anything${check ? " else" : ""}.`), score].join("\n");
    // Nothing to name and no balance to give: at least say where the score gap comes from.
    const positional = bare && !context?.material;
    // A quantified loss behind a harmless reply: say what falls, otherwise the count cannot be explained.
    return [L(`Il répond ${move.san}${taken}${promotion}${parry}.`, `They reply ${move.san}${taken}${promotion}${parry}.`), shown.length ? sentence(shown) : positional ? replyPlan(candidateFen, pv) ?? `${L("Rien ne tombe tout de suite", "Nothing falls straight away")}${butDamage(context?.before && positionalDamage(context.before.fen, context.before.uci, context.before.bestUci, pv))}.` : null, score].filter(Boolean).join("\n");
  }
  return `${head}${shown.length ? ` — ${shown.join(" ; ")}` : ""}.`;
}

/**
 * Mate or fork that the player (side opposite to `replyColor`) could have played in the position `candidateFen` and that the
 * reply `after` makes impossible or harmless; null if the reply foils no plan of this kind.
 */
function parriedFork(candidateFen: string, reply: Move, after: Chess): string | null {
  try {
    const replyColor = reply.color;
    const player = replyColor === "w" ? "b" : "w";
    const before = withTurn(candidateFen, player);
    const cheapestAttacker = (chess: Chess, square: Square) => Math.min(...chess.attackers(square, replyColor).map((from) => PIECE_VALUES[chess.get(from)?.type ?? "k"]), Infinity);
    // Only the forks that the piece that has just played begins to guard count: the rest is a side effect.
    for (const candidate of before.moves({ verbose: true })) {
      if (candidate.from === reply.to) continue;
      // Cheap filter first: the piece played must guard the arrival square without already guarding it before its reply.
      if (!after.attackers(candidate.to, replyColor).includes(reply.to) || before.attackers(candidate.to, replyColor).includes(reply.from)) continue;
      const probe = new Chess(before.fen());
      probe.move(candidate.san);
      if (cheapestAttacker(probe, candidate.to) < PIECE_VALUES[candidate.piece] || probe.attackers(candidate.to, replyColor).includes(reply.from)) continue;
      // A mate is called a mate: the king and the targeted piece would suggest a simple fork.
      const mate = probe.isCheckmate();
      const fork = mate ? "" : describeThreats(probe, candidate.to, player).find((phrase) => /^(?:fourchette|fork)/.test(phrase));
      // A fork that targets only one piece and pawns does not explain the reply.
      if (!mate && (!fork || [...fork.slice(fork.search(/qui attaque|attacking/)).matchAll(/\b(roi|cavalier|fou|tour|dame|king|knight|bishop|rook|queen)\b/g)].length < 2)) continue;
      if (!after.moves({ verbose: true }).some((m) => m.from === candidate.from && m.to === candidate.to && m.promotion === candidate.promotion)) continue;
      const again = new Chess(after.fen());
      again.move(candidate.san);
      if (!again.attackers(candidate.to, replyColor).includes(reply.to)) continue;
      if (mate) return L(`il garde ${candidate.to} et déjoue ${candidate.san}, qui aurait fait mat`, `it guards ${candidate.to} and foils ${candidate.san}, which would have been checkmate`);
      // The fork's targets are pieces of the opponent of the reply: “his”, “her”, “their”.
      return L(
        `il garde ${candidate.to} et déjoue ${candidate.san}, qui aurait fait une ${(fork ?? "").replace(/\bton\b/g, "son").replace(/\bta\b/g, "sa").replace(/\btes\b/g, "ses")}`,
        `it guards ${candidate.to} and foils ${candidate.san}, which would have been a ${(fork ?? "").replace(/\byour\b/g, "their")}`,
      );
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Why the capture of `square` by `attackerColor` was possible: piece attacked more often than it is
 * defended, a defender pinned against its king not counting (the pinner is named). Null if the capture is not surprising.
 */
export function captureReason(before: Chess, square: Square, attackerColor: "w" | "b", mover: Square): { text: string; marks: ThreatMark[]; attackers: number; defenders: number; cut: Square[]; attackerSquares: Square[]; defenderSquares: Square[]; plain: boolean } | null {
  const victim = before.get(square);
  if (!victim || victim.type === "k") return null;
  const victimColor = attackerColor === "w" ? "b" : "w";
  const attackerSquares = before.attackers(square, attackerColor);
  const attackers = attackerSquares.length;
  const rawDefenders = before.attackers(square, victimColor);
  let legalFrom = new Set<Square>();
  try {
    const simulated = withTurn(before.fen(), victimColor);
    simulated.remove(square);
    simulated.remove(mover);
    simulated.put({ type: victim.type, color: attackerColor }, square);
    legalFrom = new Set(legalCapturesOn(simulated, square).map(({ from }) => from));
  } catch {
    return null;
  }
  const legalCount = rawDefenders.filter((from) => legalFrom.has(from)).length;
  if (attackers === 0 || attackers <= legalCount) return null;
  // X-ray defender: once the capturing piece has left its square (or the capture is played), the square can be recaptured.
  if (legalCount === 0) {
    try {
      const played = new Chess(before.fen().split(" ").map((part, index) => (index === 1 ? attackerColor : index === 3 ? "-" : part)).join(" "));
      played.move({ from: mover, to: square, promotion: "q" });
      if (legalCapturesOn(played, square).length > 0) return null;
    } catch {
      // Move that cannot be replayed: we keep the static analysis.
    }
  }
  const king = before.findPiece({ type: "k", color: victimColor })[0];
  const the = definite;
  const pins: string[] = [];
  const marks: ThreatMark[] = [];
  const cut: Square[] = [];
  for (const from of rawDefenders) {
    if (legalFrom.has(from) || !king) continue;
    const df = Math.sign(from.charCodeAt(0) - king.charCodeAt(0));
    const dr = Math.sign(Number(from[1]) - Number(king[1]));
    const [pinner] = piecesAlongRay(before, from, [df, dr]);
    const diagonal = df !== 0 && dr !== 0;
    if (!pinner || pinner.color !== attackerColor || !(pinner.type === "q" || pinner.type === (diagonal ? "b" : "r"))) continue;
    const defender = before.get(from)!;
    cut.push(from);
    marks.push({ square: from, from: pinner.square, kind: "pin" }, { square: king, from, kind: "anchor" });
    pins.push(L(`${PIECE_POSSESSIVES[defender.type]} ${PIECE_NAMES[defender.type]} ${from} est cloué${feminine(defender.type)} par ${the(pinner.type)} ${PIECE_NAMES[pinner.type]} ${pinner.square}`, `${PIECE_POSSESSIVES[defender.type]} ${PIECE_NAMES[defender.type]} ${from} is pinned by the ${PIECE_NAMES[pinner.type]} ${pinner.square}`));
  }
  const legalSquares = rawDefenders.filter((from) => legalFrom.has(from));
  const capturer = before.get(mover);
  const cheapest = legalSquares.map((sq) => before.get(sq)!).sort((x, y) => PIECE_VALUES[x.type] - PIECE_VALUES[y.type])[0];
  // Recapturing is pointless if the most modest defender is worth more than the piece that took and another attacker recovers it.
  const costly = capturer && cheapest && attackers >= 2 && PIECE_VALUES[cheapest.type] > PIECE_VALUES[capturer.type] ? cheapest : null;
  const balance = L(
    `${attackers} attaquant${attackers > 1 ? "s" : ""} contre ${legalCount === 0 ? "aucun défenseur" : `${legalCount} défenseur${legalCount > 1 ? "s" : ""}`}`,
    `${attackers} attacker${attackers > 1 ? "s" : ""} against ${legalCount === 0 ? "no defender" : `${legalCount} defender${legalCount > 1 ? "s" : ""}`}`,
  );
  const recapture = costly ? L(`${PIECE_POSSESSIVES[costly.type]} ${PIECE_NAMES[costly.type]} ne peut pas reprendre sans être perdu${feminine(costly.type)}`, `${PIECE_POSSESSIVES[costly.type]} ${PIECE_NAMES[costly.type]} cannot recapture without being lost`) : "";
  const detail = `${pins.join(L(" et ", " and "))}${pins.length && recapture ? L(", et ", ", and ") : ""}${recapture}`;
  // The previous sentence always names the piece taken: no need to say it again.
  const lead = legalCount === 0 && !detail ? L(`personne ne ${the(victim.type)} gardait`, "nobody was guarding it") : L(`pas assez protégé${feminine(victim.type)} (${balance})`, `not protected enough (${balance})`);

  // The pin already says why the defence is not enough, and the board shows the count.
  const text = detail ? `${detail[0].toUpperCase()}${detail.slice(1)}` : lead;
  return { text, marks, attackers, defenders: legalCount, cut, attackerSquares, defenderSquares: legalSquares, plain: !detail };
}
