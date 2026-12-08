/** After a refused move: « What does the opponent reply? », the true refutation among three decoys. */
import { Chess, type Move, type Square } from "chess.js";
import { frenchSan } from "../reviewFormat";
import { exchangeGain, L, PIECE_VALUES, squareValues } from "./core";
import { withOtherAnswer, type OpponentChoice } from "./question";

/** `rule`: what to ask oneself next time, before confirming a move. */
export type RefutationQuestion = { choices: OpponentChoice[]; rule: string };

const seeded = (seed: string) => [...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
const uciOf = (move: Move) => `${move.from}${move.to}${move.promotion ?? ""}`;

/** A capture that would also win material: too close to the right answer to serve as a decoy. */
function winningCapture(chess: Chess, move: Move): boolean {
  if (!move.captured) return false;
  const defender = move.color === "w" ? "b" : "w";
  const mine = chess.attackers(move.to as Square, move.color).filter((square) => square !== move.from);
  const theirs = chess.attackers(move.to as Square, defender);
  return PIECE_VALUES[move.captured] - exchangeGain(PIECE_VALUES[move.piece], squareValues(chess, theirs), squareValues(chess, mine)) > 0;
}

/** What the player should have asked themselves, according to the nature of the refutation. */
function refutationRule(refutation: Move, mate: boolean): string {
  const lead = L("À retenir : avant de valider, ", "Key point: before you commit, ");
  if (mate) return lead + L("regarde les échecs qu’il pourra donner : le mat passe par là.", "look at the checks they could give: that is where mate comes from.");
  if (refutation.captured) return lead + L("demande-toi ce qu’il peut prendre.", "ask yourself what they can take.");
  if (/[+#]$/.test(refutation.san)) return lead + L("demande-toi quels échecs il peut donner.", "ask yourself which checks they can give.");
  return lead + L("demande-toi ce qu’il peut attaquer.", "ask yourself what they can attack.");
}

/**
 * Question asked in the position after the refused move (opponent on the move): its answer `refutationUci` and three plausible
 * decoys (captures that win nothing, checks, other moves of the same piece). Null if the answer is illegal
 * or if there are not three honest decoys.
 */
export function refutationQuestion(fen: string, refutationUci: string, mate = false): RefutationQuestion | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const moves = chess.moves({ verbose: true });
  const refutation = moves.find((candidate) => uciOf(candidate) === refutationUci);
  if (!refutation) return null;
  // In check, a simple parry (neither capture nor check) is not the only good answer: c3, Bd2 or Nc3 parry just as well. No question.
  if (chess.isCheck() && !refutation.captured && !/[+#]$/.test(refutation.san)) return null;
  // A decoy must not be another good answer: neither mate, nor promotion, nor winning capture.
  const honest = moves.filter((candidate) => candidate !== refutation && !candidate.san.endsWith("#") && !candidate.promotion && !winningCapture(chess, candidate));
  const group = (candidate: Move) => (candidate.captured ? 0 : candidate.san.endsWith("+") ? 1 : candidate.from === refutation.from ? 2 : 3);
  const decoys = honest
    .sort((a, b) => group(a) - group(b) || seeded(fen + uciOf(a)) - seeded(fen + uciOf(b)))
    .slice(0, 3);
  if (decoys.length < 3) return null;
  const shuffled = [refutation, ...decoys]
    .sort((a, b) => seeded(uciOf(a) + fen) - seeded(uciOf(b) + fen))
    .map((candidate) => ({ text: frenchSan(candidate.san), correct: candidate === refutation, uci: uciOf(candidate) }));
  const choices = withOtherAnswer(shuffled, L("Un autre coup", "Another move"));
  return { choices, rule: refutationRule(refutation, mate) };
}
