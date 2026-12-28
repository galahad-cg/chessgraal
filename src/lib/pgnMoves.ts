/** Moves read from the text of a PGN, without replaying the game: hundreds of games are compared or listed at once. */

/** Words of the main line: headers, comments, variations, annotations, move numbers and result left out. */
export function movetextTokens(pgn: string): string[] {
  let text = pgn
    .replace(/^\s*\[.*\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ")
    .replace(/\$\d+/g, " ");
  // Innermost first: a variation may hold others.
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/\([^()]*\)/g, " ");
  }
  return text
    .replace(/\d+\.+/g, " ")
    .split(/\s+/)
    .filter((token) => token && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}

/** A piece named by both its file and rank (“Ng1f3”) is left out: it may be long notation, which only a replay can shorten. */
const PLAIN_SAN = /^(?:O-O(?:-O)?|[KQRBN](?:[a-h]|[1-8])?x?[a-h][1-8]|(?:[a-h]x)?[a-h][1-8](?:=[QRBN])?)$/;

/** Moves in standard notation, without check signs; null if one is written another way: the game must then be replayed. */
export function plainMoves(pgn: string): string[] | null {
  const moves: string[] = [];
  for (const token of movetextTokens(pgn)) {
    const move = token.replace(/[+#!?]+$/, "");
    if (!move) continue; // annotation written apart (“e4 !?”)
    if (!PLAIN_SAN.test(move)) return null;
    moves.push(move);
  }
  return moves;
}
