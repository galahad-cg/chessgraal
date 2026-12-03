/** Engine line commented move by move. */
import { Chess, type Move, type Square } from "chess.js";
import { type Deflection } from "../deflection";
import { definite, exchangeGain, KING_WEIGHT, L, materialPoints, MAX_LINE_PLIES, noThreatFallback, PIECE_NAMES, PIECE_POSSESSIVES, PIECE_VALUES, pieceName, piecesAlongRay, replayLine, SLIDER_DIRECTIONS, SQUARES, squareValues, theirs } from "./core";
import { exchangeOpen } from "./marks";
import { replyExplanation } from "./reply";
import { maskedAim, solutionExplanation } from "./solution";

/**
 * Continuation of the engine line (opponent reply, player's riposte, then opponent move): the gain sometimes only comes at the
 * third move, for example a piece left en prise after an exchange. Returns « then the queen takes your bishop b5 », or null.
 */
export function lineFollowUp(candidateFen: string, pv: string[]): string | null {
  if (pv.length < 3) return null;
  const line = replayLine(candidateFen, pv.slice(0, 3));
  const last = line?.[2];
  if (!last?.captured || last.captured === "p" || last.captured === "k" || last.isEnPassant() || exchangeOpen(last)) return null;
  // If the middle move already took on this square a piece of at least this value, it is only the other half
  // of that exchange (your piece recaptured), not a piece that stayed en prise afterwards.
  const previous = line?.[1];
  if (previous?.captured && previous.to === last.to && PIECE_VALUES[previous.captured] >= PIECE_VALUES[last.captured]) return null;
  // Not forced: the player may take the piece that was to take (or its move escapes them), the line is then only one of the possible continuations.
  const first = line?.[0];
  if (first && new Chess(first.after).moves({ verbose: true }).some((reply) => reply.lan !== pv[1] && reply.to === last.from)) return null;
  return L(`puis ${definite(last.piece)} ${PIECE_NAMES[last.piece]} prend ${PIECE_POSSESSIVES[last.captured]} ${PIECE_NAMES[last.captured]} ${last.to}`, `then the ${PIECE_NAMES[last.piece]} takes ${PIECE_POSSESSIVES[last.captured]} ${PIECE_NAMES[last.captured]} ${last.to}`);
}

/**
 * Material gain (in pawns) of the side playing the first move of `pv` if both sides follow the line, when it is
 * notable (≥ 2 pawns) and is not recovered later: returns the final gain and the number of full moves after
 * which it appears. The balance is taken after each full move, not in the middle of an exchange. Null otherwise.
 */
export function firstMoverGain(fen: string, pv: string[], start = 0): { gain: number; moves: number } | null {
  if (pv.length < 3) return null;
  const line = replayLine(fen, pv.slice(0, MAX_LINE_PLIES));
  if (!line) return null;
  const balances: number[] = [];
  let gain = start;
  line.forEach((move, index) => {
    if (move.captured) gain += PIECE_VALUES[move.captured] * (index % 2 === 0 ? 1 : -1);
    if (index % 2 === 1) balances.push(gain);
    else if (index === line.length - 1) {
      // Line cut on a capture by the first side: the recapture is not in it, it is assumed if the square is attacked.
      const after = new Chess(move.after);
      balances.push(move.captured && after.attackers(move.to, after.turn()).length ? gain - PIECE_VALUES[move.piece] : gain);
    }
  });
  const final = balances[balances.length - 1];
  const first = balances.findIndex((balance) => balance >= 2);
  return first < 0 || final < 2 ? null : { gain: final, moves: first + 1 };
}

/** A move of the engine line, ready to be replayed on screen with its explanation (player on even ranks, opponent on odd ones; the reverse with `opponentFirst`). */
export type LineStep = { uci: string; san: string; fen: string; captured: boolean; /** Player's move, otherwise the opponent's. */ own: boolean; text: string; /** Balance of the calculation at this half-move, already included in `text`. */ tally: string[]; /** What the board shows while Galahad speaks. */ cues?: LineCue[] };

/**
 * Explains the line `pv` move by move (same length as the one used to announce a gain, so that it is visible); null if the line cannot be replayed or is too short.
 * `scoreCp`: engine score for the player with the best play (used to judge the advantage when material is equal).
 * The material balance is given only on full moves: a line cut right after a capture by the player, before the
 * opponent's recapture, is shortened so as not to announce a gain that does not exist.
 * `anyLine`: any line (not necessarily the best), the conclusion does not talk about the best defence.
 * `explained`: Galahad has just explained the first move, his step sticks to the move, unless the bubble gave no reason for it.
 */
export function lineWalkthrough(fen: string, pv: string[], scoreCp?: number | null, options: { opponentFirst?: boolean; startBalance?: number; bestCp?: number | null; anyLine?: boolean; explained?: boolean } = {}): LineStep[] | null {
  if (pv.length < 2) return null;
  const full = replayLine(fen, pv.slice(0, MAX_LINE_PLIES));
  if (!full) return null;
  let end = full.length;
  // « Last move is mine » depends on who opens the line (the opponent opens when the player has just gone wrong).
  const lastIsOwn = ((end - 1) % 2 === 0) !== Boolean(options.opponentFirst);
  if (lastIsOwn && end > 2 && (full[end - 1].captured || full[end - 1].promotion)) end--;
  const line = full.slice(0, end);
  const used = pv.slice(0, end);
  // Line ending in a mate: the material given on the way does not count, the mate concludes.
  const mates = new Chess(line[line.length - 1].after).isCheckmate();
  let before = fen;
  let balance = options.startBalance ?? 0;
  let toldBalance = 0;
  return line.map((played, index) => {
    const uci = used[index];
    const own = (index % 2 === 0) !== Boolean(options.opponentFirst);
    const gain = (played.captured ? PIECE_VALUES[played.captured] : 0) + (played.promotion ? PIECE_VALUES[played.promotion] - 1 : 0);
    balance += gain * (own ? 1 : -1);
    // Reply with no threat followed by a capture by you: the engine nevertheless judges it better than the other moves.
    const next = line[index + 1];
    const position = new Chess(before);
    const eyeing = SQUARES.map((square) => position.get(square)).find((piece, at) => SQUARES[at][0] === played.from[0] && piece && piece.color !== played.color && (piece.type === "r" || piece.type === "q"));
    const defence =
      played.isKingsideCastle() || played.isQueensideCastle()
        ? eyeing
          ? L(`il sort son roi de la colonne ${played.from[0]}, où ${PIECE_POSSESSIVES[eyeing.type]} ${PIECE_NAMES[eyeing.type]} le vise`, `they take their king off the ${played.from[0]}-file, where ${PIECE_POSSESSIVES[eyeing.type]} ${PIECE_NAMES[eyeing.type]} is eyeing it`)
          : L("il met son roi à l'abri", "they put their king to safety")
        : next?.captured && PIECE_VALUES[next.captured] >= 3
        ? L(
            `c'est sa meilleure défense : il laisse ${theirs(next.captured)} ${PIECE_NAMES[next.captured]} ${next.to} en prise, mais les autres coups lui coûteraient davantage`,
            `it is their best defence: they leave their ${PIECE_NAMES[next.captured]} ${next.to} hanging, but the other moves would cost them more`,
          )
        : L(`c'est sa meilleure ${options.opponentFirst ? "réponse" : "défense"}, sans menace immédiate`, `it is their best ${options.opponentFirst ? "reply" : "defence"}, with no immediate threat`);
    const raw = own
      ? solutionExplanation(before, uci, undefined, index > 0)
      : replyExplanation(before, uci, undefined, undefined, undefined, { lineAhead: used.slice(index) })?.replace(/^(?:Réponse : |Reply: )/, "").replace(noThreatFallback(), defence);
    // One idea per line: the move, then each reason, then the balance.
    const [head, ...reasonParts] = (raw?.replace(L(" : ", ": "), " — ") ?? played.san).replace(/.$/, "").split(" — ");
    const reasons = reasonParts.join(" — ").split(" ; ").filter(Boolean).map((reason) => `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`);
    const lines = options.explained && index === 0 && !raw?.includes(defence) ? [head] : [head, ...reasons];
    const tally: string[] = [];
    const last = index === line.length - 1;
    // Mid-exchange (after a player's move) the balance would be misleading: it is given after the opponent's reply.
    const exchanging = next?.captured && next.to === played.to;
    if (last && mates) tally.push(own ? L("Fin de la ligne : tu gagnes la partie.", "End of the line: you win the game.") : L("Fin de la ligne : tu perds la partie.", "End of the line: you lose the game."));
    else if (own === Boolean(options.opponentFirst) && !last && !exchanging && !mates) {
      // An unchanged balance teaches nothing: it is only repeated if it has moved.
      if (balance !== 0 && balance !== toldBalance) tally.push(L(`Depuis le début de la ligne, tu as ${balance > 0 ? "gagné" : "cédé"} ${materialPoints(Math.abs(balance))}.`, `Since the start of the line, you have ${balance > 0 ? "won" : "given up"} ${materialPoints(Math.abs(balance))}.`));
      toldBalance = balance;
    }
    // Line longer than what is commented (cut at MAX_LINE_PLIES): this is not its end, only the material of the moment is said.
    const truncated = pv.length > MAX_LINE_PLIES && index === line.length - 1 && line.length === MAX_LINE_PLIES;
    if (last && !mates && truncated) {
      tally.push(balance === 0
        ? L("Depuis le début de la ligne, le matériel ne change pas.", "Since the start of the line, material has not changed.")
        : L(`Depuis le début de la ligne, tu as ${balance > 0 ? "gagné" : "cédé"} ${materialPoints(Math.abs(balance))}.`, `Since the start of the line, you have ${balance > 0 ? "won" : "given up"} ${materialPoints(Math.abs(balance))}.`));
    } else if (last && !mates) {
      tally.push(lineConclusion(balance, scoreCp, options.bestCp, options.anyLine));
      const passed = typeof scoreCp === "number" && scoreCp >= 100 ? passedPawns(played.after, own ? played.color : played.color === "w" ? "b" : "w") : [];
      const playerColor = own ? played.color : played.color === "w" ? "b" : "w";
      const exposed = typeof scoreCp === "number" && scoreCp >= 100 ? exposedKing(played.after, playerColor === "w" ? "b" : "w") : null;
      const openFile = typeof scoreCp === "number" && scoreCp >= 100 ? openFileAgainstKing(played.after, playerColor) : null;
      if (openFile) tally.push(L(`Ton atout : la colonne ${openFile} est ouverte face au roi adverse, avec ta tour ou ta dame prête à s’y installer.`, `Your asset: the ${openFile}-file is open against the opposing king, with your rook or queen ready to move onto it.`));
      if (exposed) tally.push(L(`Ton atout : le roi adverse n’a plus aucun pion devant lui.`, `Your asset: the opposing king has no pawn left in front of it.`));
      if (passed.length) tally.push(L(
        `Ton atout : ${passed.length > 1 ? `les pions passés ${passed.join(" et ")}` : `le pion passé ${passed[0]}`} (plus aucun pion adverse ne peut ${passed.length > 1 ? "les" : "l’"}arrêter).`,
        `Your asset: ${passed.length > 1 ? `the passed pawns ${passed.join(" and ")}` : `the passed pawn ${passed[0]}`} (no opposing pawn can stop ${passed.length > 1 ? "them" : "it"} any more).`,
      ));
    }
    if (last && own && !mates && !truncated) {
      const pending = pendingCapture(played.after, played.color);
      if (pending) tally.push(L(`La ligne s’arrête là, mais ton dernier coup menace de gagner ${definite(pending.type)} ${PIECE_NAMES[pending.type]} ${pending.square}.`, `The line stops there, but your last move threatens to win the ${PIECE_NAMES[pending.type]} ${pending.square}.`));
    }
    const text = [...lines, ...tally].join("\n");
    const aim = own ? maskedAim(new Chess(played.after), played) : null;
    const cues: LineCue[] | undefined = aim && text.includes(aim.text.slice(1)) ? [{ fen: played.after, uci: aim.uci, kind: "pin", say: aim.say }] : undefined;
    const step = { uci, san: played.san, fen: played.after, captured: Boolean(played.captured), own, text, tally, ...(cues && { cues }) };
    before = played.after;
    return step;
  });
}

/** Player's piece (≥ knight) that the opponent could take profitably just before `reply` and that they left: a lesson about what the move prefers. */
export function declinedCapture(fenBefore: string, reply: Move, minValue = 3): { type: keyof typeof PIECE_NAMES; square: Square; capture: Move } | null {
  if (reply.captured) return null;
  const chess = new Chess(fenBefore);
  const other = reply.color === "w" ? "b" : "w";
  let best: { type: keyof typeof PIECE_NAMES; square: Square; capture: Move } | null = null;
  for (const capture of chess.moves({ verbose: true })) {
    if (!capture.captured || capture.captured === "k" || PIECE_VALUES[capture.captured] < minValue) continue;
    const attackers = chess.attackers(capture.to, reply.color);
    const gain = exchangeGain(PIECE_VALUES[capture.captured], squareValues(chess, attackers), squareValues(chess, chess.attackers(capture.to, other)));
    const cheaper = best?.square === capture.to && PIECE_VALUES[capture.piece] < PIECE_VALUES[best.capture.piece];
    if (gain > 0 && (!best || cheaper || PIECE_VALUES[capture.captured] > PIECE_VALUES[best.type])) best = { type: capture.captured, square: capture.to, capture };
  }
  return best;
}

/** Capture that seems profitable and that the opponent does not play in `line` (from their move): to submit to the engine to say what it would cost them. */
export function skippedCapture(fen: string, line: string[]): Move | null {
  const moves = replayLine(fen, line);
  if (!moves?.length) return null;
  const skipped = declinedCapture(fen, moves[0], 1);
  return skipped && !moves.some((step) => step.to === skipped.square && step.captured) ? skipped.capture : null;
}

/**
 * What the move `san` is worth, played by the player in the opponent's place, without ever saying how to answer it: it is up to the player to find it.
 * `reference`: the position before this move, from the opponent's point of view; `after`: the position after, from the point of view of the player, who is on the move.
 */
export function opponentMoveCost(san: string, reference: { scoreCp: number; mate: number | null }, after: { scoreCp: number; mate: number | null }): string {
  const played = L(`Tu joues ${san} à sa place`, `You play ${san} in their place`);
  const colon = L(" : ", ": ");
  if (after.mate !== null) return after.mate > 0 ? L(`${played} : là, tu as un mat. À toi de le trouver.`, `${played}: you have a mate there. It is up to you to find it.`) : L(`${played} : il a un mat en vue. À toi de te défendre.`, `${played}: they have a mate in sight. It is up to you to defend.`);
  // Mate and centipawns cannot be compared.
  if (reference.mate !== null) return L(`${played}. À toi de répondre.`, `${played}. It is up to you to reply.`);
  const cost = Math.round((reference.scoreCp + after.scoreCp) / 100);
  // Nothing is eaten yet: the score gap is said in words, not in points.
  if (cost >= 3) return L(`${played} : grosse erreur. À toi de la punir.`, `${played}: a big mistake. It is up to you to punish it.`);
  return cost >= 1
    ? L(`${played} : ce n’est pas son meilleur coup. À toi d’en profiter.`, `${played}${colon.trim()} it is not their best move. It is up to you to take advantage.`)
    : L(`${played} : c’est presque aussi bon. À toi de répondre.`, `${played}: it is almost as good. It is up to you to reply.`);
}

/** A moment of an explanation: the position to show, the arrow to draw on it, and the words of the bubble that lead to it. */
export type LineCue = { fen: string; uci: string; kind: "capture" | "move" | "pin" | "gain"; say: string };

/** What an avoided capture would cost, and what to show it on the board while Galahad says it. */
export type Punishment = { text: string; cues?: LineCue[] };

/** A mate comes before everything; otherwise, the weight of what falls, just above a simple threat on that piece. */
export const deflectionWeight = ({ mate, blow }: Deflection) => (mate ? KING_WEIGHT + 3 : PIECE_VALUES[blow.captured!] + 1);

/** The pin that `move` reveals on a piece of type `type` in front of the opposing king: open line and pinning piece. */
function openedPin(move: Move, type: keyof typeof PIECE_NAMES): { line: string; pinner: keyof typeof PIECE_NAMES; uci: string } | null {
  const position = new Chess(move.after);
  const king = position.findPiece({ type: "k", color: move.color === "w" ? "b" : "w" })[0];
  if (!king) return null;
  for (const direction of SLIDER_DIRECTIONS.q) {
    const [pinned, pinner] = piecesAlongRay(position, king, direction);
    const [df, dr] = direction;
    if (pinned?.type !== type || pinned.color === move.color || pinner?.color !== move.color) continue;
    if (pinner.type !== "q" && pinner.type !== (df && dr ? "b" : "r")) continue;
    if (piecesAlongRay(new Chess(move.before), pinned.square, direction)[0]?.square !== move.from) continue;
    return { line: df === 0 ? L(`la colonne ${king[0]}`, `the ${king[0]}-file`) : dr === 0 ? L(`la rangée ${king[1]}`, `rank ${king[1]}`) : L("la diagonale", "the diagonal"), pinner: pinner.type, uci: `${pinner.square}${king}` };
  }
  return null;
}

/** What `capture` would cost the opponent, if they played it instead of `reply`, according to the engine line after it (the player on the move); null if it costs them nothing clear. */
export function capturePunishment(capture: Move, { mate, pv }: { mate: number | null; pv: string[] }, reply: string): Punishment | null {
  const moves = replayLine(capture.after, pv.slice(0, MAX_LINE_PLIES));
  if (!moves?.length) return null;
  const instead = L(`au lieu de ${reply.startsWith("O-O") ? "roquer" : reply}`, `instead of ${reply.startsWith("O-O") ? "castling" : reply}`);
  const ifPlayed = L("S’il jouait", "If they played");
  const lead = `${ifPlayed} ${capture.san} ${instead}, ${moves[0].san}`;
  const line = (say: string): LineCue[] => [
    { fen: capture.before, uci: `${capture.from}${capture.to}`, kind: "capture", say },
    { fen: capture.after, uci: `${moves[0].from}${moves[0].to}`, kind: "move", say: moves[0].san },
  ];
  if (mate !== null && mate > 0) return { text: `${lead} ${L("mènerait au mat", "would lead to mate")}.`, cues: line(ifPlayed) };
  if (!firstMoverGain(capture.after, pv, -PIECE_VALUES[capture.captured!])) return null;
  const won = moves.flatMap((move, index) => (index % 2 === 0 && move.captured ? [move.captured] : [])).sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a])[0];
  if (!won) return null;
  const his = `${theirs(won)} ${PIECE_NAMES[won]}`;
  const pin = openedPin(moves[0], won);
  if (!pin) {
    const blow = moves.find((move, index) => index % 2 === 0 && move.captured === won);
    const gain: LineCue[] = blow && blow !== moves[0] ? [{ fen: blow.before, uci: `${blow.from}${blow.to}`, kind: "gain", say: L(`coûterait ${his}`, `would cost ${his}`) }] : [];
    return { text: L(`${lead} lui coûterait ${his}.`, `${lead} would cost them ${his}.`), cues: [...line(ifPlayed), ...gain] };
  }
  const bait = capture.captured!;
  const taking = L(`s’il ${definite(bait)} prenait`, "if they took it");
  return {
    text: L(
      `${definite(bait) === "la" ? "Ta" : "Ton"} ${PIECE_NAMES[bait]} ${capture.to} est un appât : ${taking} ${instead}, ${moves[0].san} ouvrirait ${pin.line} et ${pieceName(pin.pinner)} clouerait ${his} sur son roi.`,
      `Your ${PIECE_NAMES[bait]} ${capture.to} is a bait: ${taking} ${instead}, ${moves[0].san} would open ${pin.line} and ${pieceName(pin.pinner)} would pin ${his} to their king.`,
    ),
    cues: [...line(taking), { fen: moves[0].after, uci: pin.uci, kind: "pin", say: L(`clouerait ${his}`, `would pin ${his}`) }],
  };
}

/** Opposing piece that `color` can take profitably on the next move (favourable exchange), the most valuable first; null if none. */
function pendingCapture(fen: string, color: "w" | "b"): { type: keyof typeof PIECE_NAMES; square: Square } | null {
  const chess = new Chess(fen);
  const other = color === "w" ? "b" : "w";
  let best: { type: keyof typeof PIECE_NAMES; square: Square; gain: number } | null = null;
  for (const square of SQUARES) {
    const piece = chess.get(square);
    if (!piece || piece.color !== other || piece.type === "k") continue;
    const mine = chess.attackers(square, color);
    if (!mine.length) continue;
    const gain = exchangeGain(PIECE_VALUES[piece.type], squareValues(chess, mine), squareValues(chess, chess.attackers(square, other)));
    if (gain >= 2 && (!best || gain > best.gain)) best = { type: piece.type, square, gain };
  }
  return best;
}

/** End-of-line sentence: material, and positional judgement only if confirmed by the engine's score. */
function lineConclusion(balance: number, scoreCp?: number | null, bestCp?: number | null, anyLine = false): string {
  const known = typeof scoreCp === "number";
  // Even the engine's best move leaves the game lost: no point in looking for a move that saves it, only less bad moves.
  if (typeof bestCp === "number" && bestCp <= -300) return L(`Fin de la ligne : la position est déjà perdue, même avec le meilleur coup. Il ne reste que des coups moins mauvais que d’autres.`, `End of the line: the position is already lost, even with the best move. All that is left is moves that are less bad than others.`);
  if (balance > 0) return L(`Fin de la ligne : tu gagnes ${materialPoints(balance)}.`, `End of the line: you win ${materialPoints(balance)}.`);
  if (balance < 0) return L(`Fin de la ligne : tu cèdes ${materialPoints(-balance)}${known && scoreCp >= 50 ? ", mais ta position compense" : ""}.`, `End of the line: you give up ${materialPoints(-balance)}${known && scoreCp >= 50 ? ", but your position makes up for it" : ""}.`);
  if (!known) return L("Fin de la ligne : matériel inchangé.", "End of the line: material unchanged.");
  if (scoreCp >= 100) return L(`Fin de la ligne : matériel inchangé, mais tu es mieux. Ça se joue sur la position.`, `End of the line: material unchanged, but you are better. It comes down to the position.`);
  if (scoreCp <= -100) return L(`Fin de la ligne : matériel inchangé, mais ça reste difficile${anyLine ? "" : ". C’est ta meilleure défense"}.`, `End of the line: material unchanged, but it stays difficult${anyLine ? "" : ". It is your best defence"}.`);
  return L(`Fin de la ligne : matériel inchangé, position équilibrée${anyLine ? "" : ". Tu ne perds pas de terrain"}.`, `End of the line: material unchanged, balanced position${anyLine ? "" : ". You are not losing ground"}.`);

}

/** Squares of the pawns of `color` with no opposing pawn in front of them, neither on their file nor on the neighbouring files. */
export function passedPawns(fen: string, color: "w" | "b"): Square[] {
  const chess = new Chess(fen);
  const enemy = color === "w" ? "b" : "w";
  return SQUARES.filter((square) => {
    const piece = chess.get(square);
    if (!piece || piece.type !== "p" || piece.color !== color) return false;
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]);
    return !SQUARES.some((other) => {
      const p = chess.get(other);
      if (!p || p.type !== "p" || p.color !== enemy) return false;
      const otherRank = Number(other[1]);
      return Math.abs(other.charCodeAt(0) - 97 - file) <= 1 && (color === "w" ? otherRank > rank : otherRank < rank);
    });
  });
}

/** Square of the king of `color` if it has no pawn of its own side in front of it (neighbouring files included) while the other side keeps a queen or rook; otherwise null. */
export function exposedKing(fen: string, color: "w" | "b"): Square | null {
  const chess = new Chess(fen);
  const enemy = color === "w" ? "b" : "w";
  const king = chess.findPiece({ type: "k", color: color })[0];
  if (!king) return null;
  if (!SQUARES.some((square) => { const p = chess.get(square); return p?.color === enemy && (p.type === "q" || p.type === "r"); })) return null;
  const file = king.charCodeAt(0) - 97;
  const rank = Number(king[1]);
  const shielded = SQUARES.some((square) => {
    const p = chess.get(square);
    if (!p || p.type !== "p" || p.color !== color || Math.abs(square.charCodeAt(0) - 97 - file) > 1) return false;
    return color === "w" ? Number(square[1]) > rank : Number(square[1]) < rank;
  });
  return shielded ? null : king;
}

/** File of the opponent's king of `color` if no pawn (of either side) remains there and `color` has a rook or a queen; otherwise null. */
export function openFileAgainstKing(fen: string, color: "w" | "b"): string | null {
  const chess = new Chess(fen);
  const king = chess.findPiece({ type: "k", color: color === "w" ? "b" : "w" })[0];
  if (!king) return null;
  if (!SQUARES.some((square) => { const p = chess.get(square); return p?.color === color && (p.type === "q" || p.type === "r"); })) return null;
  const open = !SQUARES.some((square) => square[0] === king[0] && chess.get(square)?.type === "p");
  return open ? king[0] : null;
}
