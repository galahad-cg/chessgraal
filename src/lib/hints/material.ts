/** Material comparison between two lines. */
import { Chess, type Move } from "chess.js";
import { cheapestRecapture, L, MATERIAL_PLIES, type MaterialComparison, materialOf, PIECE_ARTICLES, PIECE_NAMES, PIECE_POSSESSIVES, PIECE_VALUES, replayLine } from "./core";
import { firstMoverGain } from "./line";
import { exchangeOpen } from "./marks";
import { lineContinuation } from "./solution";

/** The captures of a line once the equal-value exchanges are removed: what `me` loses and what it wins in return. */
function unpairedCaptures(moves: Move[], me: "w" | "b"): { lost: Move[]; won: Map<keyof typeof PIECE_NAMES, Move[]> } {
  const lost = moves.filter((move) => move.color !== me && move.captured);
  const crowned = moves.some((move) => move.color !== me && move.promotion === "q");
  const won = new Map<keyof typeof PIECE_NAMES, Move[]>();
  for (const move of moves) {
    if (move.color !== me || !move.captured) continue;
    // The queen born from a pawn then recaptured only cost the opponent a pawn.
    const type = crowned && move.captured === "q" ? "p" : move.captured;
    const even = lost.findIndex((piece) => PIECE_VALUES[piece.captured!] === PIECE_VALUES[type]);
    if (even >= 0) lost.splice(even, 1);
    else won.set(type, [...(won.get(type) ?? []), move]);
  }
  return { lost, won };
}

/** What falls in a losing line, once the equal-value exchanges are removed: the two biggest losses, what it takes in return (without which the final count cannot be explained) and the opposing queen that is born. */
function materialStory(moves: Move[], me: "w" | "b"): string | null {
  const { lost, won } = unpairedCaptures(moves, me);
  const crowned = moves.some((move) => move.color !== me && move.promotion === "q");
  const queenTaken = moves.some((move) => move.color === me && move.captured === "q");
  const biggest = [...lost].sort((a, b) => PIECE_VALUES[b.captured!] - PIECE_VALUES[a.captured!]).slice(0, 2);
  const named = lost.filter((move) => biggest.includes(move));
  const taken = (move: Move) => (move.isEnPassant() ? `${move.to[0]}${move.from[1]}` : move.to);
  // A piece is named by its square on the board shown (your move played, their reply announced), not where it is taken later.
  const square = (move: Move) => {
    let at = taken(move);
    for (let index = moves.indexOf(move) - 1; index >= 2; index -= 1) {
      const step = moves[index];
      if (step.color === move.color) continue;
      if (step.to === at) {
        if (step.promotion) return taken(move);
        at = step.from;
      } else if (step.isKingsideCastle() && at === `f${step.to[1]}`) at = `h${step.to[1]}`;
      else if (step.isQueensideCastle() && at === `d${step.to[1]}`) at = `a${step.to[1]}`;
    }
    return at;
  };
  const [first, second] = named;
  const pieces = second && first.captured === second.captured
    ? L(
      `tes ${square(first) === square(second) ? `deux ${PIECE_NAMES[first.captured!]}s en ${square(first)}` : `${PIECE_NAMES[first.captured!]}s ${square(first)} et ${square(second)}`}`,
      `your ${square(first) === square(second) ? `two ${PIECE_NAMES[first.captured!]}s on ${square(first)}` : `${PIECE_NAMES[first.captured!]}s ${square(first)} and ${square(second)}`}`,
    )
    : named.map((move) => `${PIECE_POSSESSIVES[move.captured!]} ${PIECE_NAMES[move.captured!]} ${square(move)}`).join(L(" puis ", " then "));
  // The gain's square is specified in the singular: without it, “against a pawn” suggests it was on the square that falls.
  const against = [...won].map(([type, wins]) => `${wins.length > 1 ? (wins.length === 2 ? L("deux", "two") : wins.length) : PIECE_ARTICLES[type]} ${PIECE_NAMES[type]}${wins.length > 1 ? "s" : ""}${wins.length === 1 ? ` ${square(wins[0])}` : ""}`).join(L(" et ", " and "));
  const fall = pieces ? `${pieces} ${L(named.length > 1 ? "tombent" : "tombe", named.length > 1 ? "fall" : "falls")}${against ? `${L(", contre ", ", in return for ")}${against}` : ""}.` : "";
  const sentence = [fall, crowned && !queenTaken ? L("Son pion fait dame.", "Their pawn promotes to a queen.") : ""].filter(Boolean).join(" ");
  return sentence ? sentence.charAt(0).toUpperCase() + sentence.slice(1) : null;
}

/**
 * Does a piece “fall” in this line only because the line does not move it? The engine line is a shallow search: where the piece
 * attacked at the opponent's last move had a safe square to go to (not attacked, or only by a more valuable piece), announcing that it falls would be false.
 */
function avoidableLoss(moves: Move[], me: "w" | "b"): boolean {
  const unpaired = unpairedCaptures(moves, me).lost;
  for (let index = 3; index < moves.length; index += 2) {
    const capture = moves[index];
    const mine = moves[index - 1];
    if (!capture.captured || !unpaired.includes(capture) || capture.captured === "p" || mine.color !== me) continue;
    // The piece moved just before: it walked into the capture, nothing to rescue.
    if (mine.from === capture.to || mine.to === capture.to) continue;
    try {
      const position = new Chess(mine.before);
      const opponent = me === "w" ? "b" : "w";
      const value = PIECE_VALUES[capture.captured];
      const escapes = position.moves({ square: capture.to, verbose: true }).some((move) => {
        const after = new Chess(move.after);
        const attacker = cheapestRecapture(after, move.to, opponent);
        return attacker === null || attacker > value;
      });
      if (escapes) return true;
    } catch {
      // A position that cannot be rebuilt does not clear the line.
    }
  }
  return false;
}

/**
 * Compares, in material points, the engine line after the refused move and that of the best move, each taken once its exchanges are over.
 * Returns a sentence only if the best move does better by at least one point; null otherwise (or if a line cannot be replayed, stops mid-exchange or contradicts this count further on).
 * `gapCp` is the score gap between the two moves: much smaller than the material gap, it says the player wins this material too, later, and the best move is no longer cited.
 */
export function materialComparison(fenBefore: string, playedUci: string, candidatePv: string[], bestPv: string[], gapCp = Infinity): MaterialComparison | null {
  const balanceAfter = (line: string[], plies: number) => {
    const moves = replayLine(fenBefore, line);
    if (!moves || moves.length < plies) return null;
    let end = plies;
    while (end < moves.length && moves[end - 1].captured) end += 1;
    const last = moves[end - 1];
    if (exchangeOpen(last)) return null;
    const before = new Chess(fenBefore);
    const after = new Chess(last.after);
    const me = before.turn();
    const opponent = me === "w" ? "b" : "w";
    const balance = (position: Chess) => materialOf(position, me) - materialOf(position, opponent) - materialOf(before, me) + materialOf(before, opponent);
    return { value: balance(after), line: moves.slice(0, end), traded: moves.slice(0, end).some((move) => move.captured), later: moves.slice(end).filter((move) => !exchangeOpen(move)).map((move) => balance(new Chess(move.after))) };
  };
  const playedLine = [playedUci, ...candidatePv];
  let plies = Math.min(MATERIAL_PLIES, playedLine.length, bestPv.length);
  plies -= plies % 2;
  if (plies < 2) return null;
  const playedEnd = balanceAfter(playedLine, plies);
  const bestEnd = balanceAfter(bestPv, plies);
  if (!playedEnd || !bestEnd) return null;
  const { value: played } = playedEnd;
  const { value: best } = bestEnd;
  // Further on, the player recovers or the best move gives back: announcing this count would be false.
  if (best - played < 1 || playedEnd.later.some((value) => value >= played + 2) || bestEnd.later.some((value) => value <= best - 2)) return null;
  // A piece that could simply have moved away: the line is not a forced loss, the count would be false.
  if (played < 0 && avoidableLoss(playedEnd.line, new Chess(fenBefore).turn())) return null;
  const points = (value: number) => `${Math.abs(value)} point${Math.abs(value) > 1 ? "s" : ""}`;
  const gain = (value: number) => L(`te fait gagner ${points(value)}`, `gains you ${points(value)}`);
  const story = played < 0 ? materialStory(playedEnd.line, new Chess(fenBefore).turn()) : null;
  // A loss is only quantified by naming what is eaten; the capture the bubble has just announced is not repeated.
  if (played < 0 && !story) return null;
  const reply = playedEnd.line[1];
  // A reply that promotes is already announced (“b1=Q, promoting to a queen”): its queen is not born twice.
  const told = reply?.promotion === "q" ? story?.replace(L("Son pion fait dame.", "Their pawn promotes to a queen."), "").trim() : story;
  const announced = !told || (reply?.captured && told.toLowerCase() === `${PIECE_POSSESSIVES[reply.captured]} ${PIECE_NAMES[reply.captured]} ${reply.to} ${L("tombe", "falls")}.`);
  const cost = `${announced ? "" : `${told} `}${L("Ça te coûte", "That costs you")} ${points(played)}`;
  if ((best - played) * 100 > gapCp * 2 + 100) return played < 0 ? { text: `${cost}.`, played } : null;
  // The player may retry: naming the best move would give the solution.
  // Pieces have just fallen in the bubble: “nothing lost” would sound wrong there.
  const even = playedEnd.traded ? L("Au final, le matériel s’équilibre", "In the end, the material evens out") : L("Rien de perdu", "Nothing lost");
  const text = played < 0
    ? `${cost}${best > 0 ? `${L(", le meilleur ", ", whereas the best move ")}${gain(best)}` : ""}.`
    : played ? L(`Ton coup ${gain(played)}, le meilleur ${gain(best)}.`, `Your move ${gain(played)}, whereas the best move ${gain(best)}.`) : L(`${even}, mais il y avait ${points(best)} à gagner.`, `${even}, but there were ${points(best)} to be won.`);

  return { text, played };
}

/** Does the engine line win material in the short term (the one announced by `solutionExplanation`)? Otherwise walking through it teaches nothing. */
export function lineWinsMaterial(fen: string, pv: string[]): boolean {
  return firstMoverGain(fen, pv) !== null;
}

/** Does the engine's reply to the player's move cost it material in the short term (counts the piece taken by this move)? */
export function lineLosesMaterial(candidateFen: string, pv: string[], playerCaptured?: string): boolean {
  return lineContinuation(candidateFen, pv, playerCaptured) !== null;
}

/** Value in points of the piece taken (chess.js type), 0 if none. */
export const capturedValue = (type?: string): number => (type ? PIECE_VALUES[type as keyof typeof PIECE_VALUES] ?? 0 : 0);
