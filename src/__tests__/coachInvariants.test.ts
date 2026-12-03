import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import { replyExplanation, lineWalkthrough, solutionExplanation, bestMoveTheme, pieceHint } from "../lib/hints";

/**
 * Coach test bench: we replay hundreds of positions (random games with a fixed seed) and, for each possible answer,
 * independently check every claim of the message (pin, piece en prise, defenders, protection…).
 * A failure signals a wrong message, not an awkward one: each user feedback becomes a permanent case here.
 */

const NAMES: Record<string, PieceSymbol> = { pion: "p", cavalier: "n", fou: "b", tour: "r", dame: "q", roi: "k" };
const PIECE = "(pion|cavalier|fou|tour|dame|roi)";
const OWNER = "(?:ton|ta|son|sa)";

/** Pseudo-random generator with a fixed seed (mulberry32): the test bench stays reproducible. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Positions from real games (Lichess sample, CC0): same criteria as the random corpus (one half-move in three from the 9th on, not in check). */
function realCorpus(games: number): string[] {
  const lines = readFileSync(process.env.COACH_FILE ?? "src/__tests__/fixtures/lichess-sample.txt", "utf8").split("\n").filter((line) => line && !line.startsWith("#"));
  const fens: string[] = [];
  for (const line of lines.slice(0, games)) {
    const chess = new Chess();
    for (const [ply, san] of line.split(" ").slice(1).entries()) {
      chess.move(san);
      if (ply >= 8 && ply % 3 === 0 && !chess.isCheck() && !chess.isGameOver()) fens.push(chess.fen());
    }
  }
  return fens;
}

function corpus(games: number, plies: number): string[] {
  // COACH_FENS="fen1|fen2": replays only these positions (check a fixed defect without rerunning the whole bench).
  if (process.env.COACH_FENS) return process.env.COACH_FENS.split("|");
  if (process.env.COACH_REAL) return realCorpus(games);
  const random = rng(20240611);
  const fens: string[] = [];
  for (let game = 0; game < games; game++) {
    const chess = new Chess();
    for (let ply = 0; ply < plies && !chess.isGameOver(); ply++) {
      const moves = chess.moves();
      chess.move(moves[Math.floor(random() * moves.length)]);
      if (ply >= 8 && ply % 3 === 0 && !chess.isCheck()) fens.push(chess.fen());
    }
  }
  return fens;
}

/** A piece is pinned against its king if, once removed, an opposing piece would attack the king. */
function isAbsolutelyPinned(fen: string, square: Square): boolean {
  const chess = new Chess(fen);
  const piece = chess.get(square);
  if (!piece || piece.type === "k") return false;
  chess.remove(square);
  const king = (["a", "b", "c", "d", "e", "f", "g", "h"] as const)
    .flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square))
    .find((sq) => chess.get(sq)?.type === "k" && chess.get(sq)?.color === piece.color);
  return Boolean(king && chess.attackers(king, piece.color === "w" ? "b" : "w").length);
}

type Violation = { fen: string; reply: string; text: string; problem: string };

function check(candidateFen: string, reply: { from: Square; to: Square; promotion?: string; captured?: PieceSymbol }, text: string): string[] {
  const problems: string[] = [];
  const before = new Chess(candidateFen);
  const mover: Color = before.turn();
  const victim: Color = mover === "w" ? "b" : "w";
  const after = new Chess(candidateFen);
  after.move({ from: reply.from, to: reply.to, promotion: reply.promotion });

  // Form: no technical residue, no empty line, no double space.
  if (/undefined|NaN|\[object|\$\{/.test(text)) problems.push("résidu technique dans le texte");
  if (/\n\s*\n/.test(text) || /  /.test(text)) problems.push("ligne vide ou double espace");

  // Agreement: rook and queen are feminine (ta/sa/une/la), pawn, knight, bishop and king masculine (ton/son/un/le).
  for (const match of text.matchAll(/\b(ta|sa|une|la) (pion|cavalier|fou|roi)\b|\b(ton|son|un|le) (tour|dame)\b/g)) problems.push(`accord : « ${match[0]} »`);

  // « ta/ton X en sq est cloué(e) »: the piece must really be pinned against its king.
  for (const match of text.matchAll(new RegExp(`${OWNER} ${PIECE} en ([a-h][1-8]) est cloué`, "g"))) {
    const square = match[2] as Square;
    const piece = after.get(square);
    if (!piece || piece.type !== NAMES[match[1]]) problems.push(`clouage : aucune pièce « ${match[1]} » en ${square}`);
    else if (text.includes("contre ton roi") || text.includes("par ")) {
      if (!isAbsolutelyPinned(after.fen(), square) && !/devant/.test(text)) problems.push(`clouage annoncé en ${square} mais la pièce n'est pas clouée contre le roi`);
    }
  }

  // « reste en prise »: the named piece exists, belongs to the victim and is attacked by the side that has just played.
  for (const match of text.matchAll(new RegExp(`${OWNER} ${PIECE} en ([a-h][1-8]) reste en prise`, "g"))) {
    const square = match[2] as Square;
    const piece = after.get(square);
    if (!piece || piece.type !== NAMES[match[1]] || piece.color !== victim) problems.push(`« en prise » : pièce introuvable en ${square}`);
    else if (!after.attackers(square, mover).length) problems.push(`« en prise » mais ${square} n'est pas attaquée`);
  }

  // « Personne ne le gardait » and its variants: no legal recapture must exist on the capture square.
  if (/[Pp]ersonne ne (?:l[ea] )?gardait|sans défense|ne l[ea] protégeait/.test(text) && reply.captured) {
    const recapture = after.moves({ verbose: true }).some((m) => m.to === reply.to && m.captured);
    if (recapture) problems.push(`« pas protégé » mais ${reply.to} peut être reprise`);
  }

  // « attaqué(e) N fois pour M défenseur(s) »: the counts must match the position.
  for (const match of text.matchAll(new RegExp(`${OWNER} ${PIECE} en ([a-h][1-8]) reste attaquée? (\\d+) fois pour (\\d+) défenseur`, "g"))) {
    const square = match[2] as Square;
    if (!after.get(square)) { problems.push(`décompte : rien en ${square}`); continue; }
    const attackers = after.attackers(square, mover).filter((from) => from !== reply.to || !after.moves({ verbose: true }).some((m) => m.to === reply.to && m.captured)).length;
    const defenders = after.attackers(square, victim).length;
    if (attackers !== Number(match[3]) && after.attackers(square, mover).length !== Number(match[3])) problems.push(`décompte d'attaquants faux en ${square} (annoncé ${match[3]}, réel ${attackers})`);
    if (defenders !== Number(match[4])) problems.push(`décompte de défenseurs faux en ${square} (annoncé ${match[4]}, réel ${defenders})`);
  }

  // « fourchette du/de la X, qui attaque … en sq »: the piece that has just played must attack the named square.
  const fork = /fourchette (?:du|de la) [a-zé]+, qui attaque ([^;.\n]*)/.exec(text);
  if (fork && !/déjoue/.test(text)) {
    for (const target of fork[1].matchAll(/en ([a-h][1-8])/g)) {
      if (!after.attackers(target[1] as Square, mover).includes(reply.to)) problems.push(`fourchette : ${target[1]} n'est pas attaquée par la pièce jouée`);
    }
  }

  // « il pouvait prendre X en sq »: the capture must exist, be legal, and not have been played.
  for (const match of text.matchAll(/il pouvait prendre (?:ton|ta) ([a-zé]+) en ([a-h][1-8])/g)) {
    const legal = before.moves({ verbose: true }).some((m) => m.to === match[2] && m.captured === NAMES[match[1]]);
    if (!legal || reply.captured) problems.push(`capture laissée : aucune prise légale de ${match[1]} en ${match[2]}`);
  }

  // Check, mate, promotion and captured piece: the message's title must match the move actually played.
  if (after.isCheckmate() !== /échec et mat/.test(text)) problems.push("mat annoncé à tort ou oublié");
  if (!after.isCheckmate() && (!text.includes(reply.san) || /avec échec/.test(text))) problems.push("échec oublié, ou dit deux fois avec le « + » du coup");
  if (/promouvant/.test(text) !== Boolean(reply.promotion)) problems.push("promotion annoncée à tort ou oubliée");
  const capturedName = /(?:captur(?:e|er) (?:un|une)|\bprend (?:ton|ta)|reprendre (?:le|la)) (pion|cavalier|fou|tour|dame)|\b(?:le|la) (pion|cavalier|fou|tour|dame) tombe/.exec(text);
  if (capturedName && NAMES[capturedName[1] ?? capturedName[2]] !== reply.captured) problems.push("pièce capturée mal nommée");
  // An exchange is announced without naming the captured piece: « échanger les dames », « échanger des pièces de même valeur ».
  const exchange = /pour échanger (?:les (pion|cavalier|fou|tour|dame)s?|des pièces de même valeur)/.exec(text);
  if (exchange?.[1] && NAMES[exchange[1]] !== reply.captured) problems.push("pièce échangée mal nommée");
  if (reply.captured && !capturedName && !exchange && !after.isCheckmate()) problems.push("capture non mentionnée");

  // Importance: the piece that has just played, safe, attacks a rook or a queen of the player: the message must mention it.
  const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const moved = after.get(reply.to);
  if (moved && moved.type !== "k" && !after.isCheckmate() && !/mat/.test(text)) {
    const victimAttackers = after.attackers(reply.to, victim).map((from) => VALUES[after.get(from)?.type ?? "p"] ?? 100);
    // Safe piece: nobody less valuable can take it, and if it can be taken it is defended.
    const safe = !victimAttackers.length || (Math.min(...victimAttackers) >= VALUES[moved.type] && after.attackers(reply.to, mover).length > 0);
    if (safe) {
      const squares = (["a", "b", "c", "d", "e", "f", "g", "h"] as const).flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square));
      for (const square of squares) {
        const piece = after.get(square);
        if (!piece || piece.color !== victim || piece.type === "k" || VALUES[piece.type] < 5 || VALUES[piece.type] <= VALUES[moved.type] - 0) continue;
        if (!after.attackers(square, mover).includes(reply.to)) continue;
        // A pinned piece that « attacks » cannot capture: the threat does not exist.
        if (!legalCaptureFrom(after, reply.to, mover).has(square)) continue;
        const defended = after.attackers(square, victim).length > 0;
        if (defended && VALUES[piece.type] <= VALUES[moved.type]) continue;
        // Real attack: no pin on the piece that plays (the test stays cautious).
        // « … à l'abri de sa dame et la menace » names the attacked piece without its square.
        if (!text.includes(square) && !/ et (?:le|la) menace/.test(text)) problems.push(`omission : ${piece.type === "q" ? "la dame" : "la tour"} en ${square} est attaquée en sécurité mais le message n'en parle pas`);
      }
    }
  }
  return problems;
}

/** Squares that the piece on `from` can really capture (pins included), even if it is not its turn. */
function legalCaptureFrom(chess: Chess, from: Square, color: "w" | "b"): Set<Square> {
  const parts = chess.fen().split(" ");
  parts[1] = color;
  parts[3] = "-";
  return new Set(new Chess(parts.join(" ")).moves({ square: from, verbose: true }).filter((m) => m.captured).map((m) => m.to));
}

const after0 = (fen: string, move: { from: string; to: string; promotion?: string }) => {
  const chess = new Chess(fen);
  chess.move({ from: move.from, to: move.to, promotion: move.promotion });
  return chess;
};

const kingSquare = (chess: Chess, color: Color): Square =>
  ("abcdefgh".split("").flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square))).find((sq) => {
    const piece = chess.get(sq);
    return piece?.type === "k" && piece.color === color;
  })!;

/** True if, from `from`, a line (file, rank or diagonal) crosses an opposing piece and then another opposing piece behind it. */
function hasLineThrough(chess: Chess, from: Square, color: Color): boolean {
  const file = from.charCodeAt(0) - 97;
  const rank = Number(from[1]) - 1;
  for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const hits: boolean[] = [];
    for (let f = file + df, r = rank + dr; f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2; f += df, r += dr) {
      const piece = chess.get(`${String.fromCharCode(97 + f)}${r + 1}` as Square);
      if (piece) hits.push(piece.color !== color);
    }
    if (hits.length === 2 && hits.every(Boolean)) return true;
  }
  return false;
}

describe("coach : invariants sur des positions aléatoires", () => {
  // By default a small sample (the suite stays fast); COACH_GAMES=60 for an in-depth run (several minutes).
  const fens = process.env.COACH_GAMES ? corpus(Number(process.env.COACH_GAMES), 70) : corpus(1, 70).slice(0, 8);

  it("le corpus est assez riche", () => {
    if (!process.env.COACH_FENS) expect(fens.length).toBeGreaterThan(5);
  });

  it("aucune affirmation de replyExplanation n'est fausse", () => {
    const violations: Violation[] = [];
    let explained = 0;
    for (const fen of fens) {
      const chess = new Chess(fen);
      for (const reply of chess.moves({ verbose: true })) {
        const uci = `${reply.from}${reply.to}${reply.promotion ?? ""}`;
        for (const scores of explained % 4 === 0 ? [undefined, { playedCp: -150, bestCp: 40 }] : [undefined]) {
          const text = replyExplanation(fen, uci, undefined, scores);
          if (!text) continue;
          explained++;
          for (const problem of check(fen, reply, text)) violations.push({ fen, reply: reply.san, text, problem });
        }
      }
    }
    if (!process.env.COACH_FENS) expect(explained).toBeGreaterThan(100);
    expect(violations.slice(0, 8)).toEqual([]);
  }, process.env.COACH_GAMES ? 3_600_000 : 120_000);

  it("lineWalkthrough : libellés, pièces et bilan collent à la ligne", () => {
    const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const material = (chess: Chess, color: Color) => chess.board().flat().reduce((sum, piece) => (piece && piece.type !== "k" ? sum + (piece.color === color ? 1 : -1) * VALUES[piece.type] : sum), 0);
    const bad: string[] = [];
    for (const fen of fens.slice(0, 150)) {
      const chess = new Chess(fen);
      const line: string[] = [];
      for (let i = 0; i < 6 && !chess.isGameOver(); i++) {
        const moves = chess.moves({ verbose: true });
        const m = moves.find((candidate) => candidate.captured) ?? moves[0];
        chess.move(m);
        line.push(`${m.from}${m.to}${m.promotion ?? ""}`);
      }
      for (const opponentFirst of [false, true]) {
        const steps = lineWalkthrough(fen, line, 0, { opponentFirst }) ?? [];
        const start = new Chess(fen);
        const player: Color = opponentFirst ? (start.turn() === "w" ? "b" : "w") : start.turn();
        const startBalance = material(start, player);
        const replay = new Chess(fen);
        steps.forEach((step, index) => {
          const before = replay.fen();
          const mover = replay.turn();
          const move = replay.move({ from: step.uci.slice(0, 2) as Square, to: step.uci.slice(2, 4) as Square, promotion: step.uci[4] });
          const head = step.text.split("\n")[0];
          if (step.own !== (mover === player) || !head.startsWith(move.san)) bad.push(`${before} ${step.uci}: titre « ${head} » au lieu de ${move.san}, ou mauvais camp`);
          const named = /pour (?:capturer (?:un|une)|reprendre (?:le|la)) (pion|cavalier|fou|tour|dame)/.exec(head);
          const exchanged = /pour échanger (?:les (pion|cavalier|fou|tour|dame)s?|des pièces de même valeur)/.exec(head);
          // A mate is announced without naming the captured piece.
          if (!move.san.endsWith("#") && Boolean(named ?? exchanged) !== Boolean(move.captured) || (named && NAMES[named[1]] !== move.captured) || (exchanged?.[1] && NAMES[exchanged[1]] !== move.captured)) bad.push(`${before} ${step.uci}: pièce capturée mal nommée dans « ${head} »`);
          for (const menace of step.text.matchAll(new RegExp(`Menace (?:ton|ta|son|sa) ${PIECE} en ([a-h][1-8])`, "g"))) {
            const square = menace[2] as Square;
            if (!replay.get(square) || (!replay.attackers(square, mover).includes(move.to) && !replay.attackers(square, mover).length)) bad.push(`${before} ${step.uci}: menace sur ${square} sans attaquant`);
          }
          const balance = /tu es en (avance|retard) de (\d+) points?/.exec(step.text);
          if (balance && index === steps.length - 1) {
            const delta = material(replay, player) - startBalance;
            const claimed = (balance[1] === "avance" ? 1 : -1) * Number(balance[2]);
            if (claimed !== delta) bad.push(`${fen}: bilan annoncé ${claimed}, réel ${delta}`);
          }
        });
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, process.env.COACH_GAMES ? 3_600_000 : 120_000);

  it("aucune affirmation de solutionExplanation n'est fausse", () => {
    const violations: Violation[] = [];
    let explained = 0;
    for (const fen of fens) {
      for (const move of new Chess(fen).moves({ verbose: true })) {
        const text = solutionExplanation(fen, `${move.from}${move.to}${move.promotion ?? ""}`);
        if (!text) continue;
        explained++;
        for (const problem of check(fen, move, text)) violations.push({ fen, reply: move.san, text, problem });
      }
    }
    if (!process.env.COACH_FENS) expect(explained).toBeGreaterThan(100);
    expect(violations.slice(0, 8)).toEqual([]);
  }, process.env.COACH_GAMES ? 3_600_000 : 120_000);

  it("bestMoveTheme et pieceHint ne mentent pas", () => {
    const bad: string[] = [];
    let themes = 0;
    const squares = "abcdefgh".split("").flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square));
    for (const fen of fens) {
      for (const move of new Chess(fen).moves({ verbose: true })) {
        const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
        const steps = (Number(move.to[1]) - Number(move.from[1])) * (move.color === "w" ? 1 : -1);
        const hint = pieceHint(fen, uci) ?? "";
        const expected = steps > 0 ? "avance" : steps < 0 ? "recule" : "latéralement";
        if (!hint.includes(expected)) bad.push(`${fen} ${move.san}: ${hint}`);
        const theme = bestMoveTheme(fen, uci);
        if (theme === "un clouage" || theme === "une enfilade") {
          const after = new Chess(fen);
          after.move(move);
          if (!hasLineThrough(after, move.to, move.color)) bad.push(`${fen} ${move.san}: ${theme} annoncé, aucune ligne de ${move.piece} vers deux pièces adverses`);
        }
        if (theme === "un échec à la découverte" && !(after0(fen, move).isCheck() && !after0(fen, move).attackers(kingSquare(after0(fen, move), move.color === "w" ? "b" : "w"), move.color).includes(move.to))) {
          bad.push(`${fen} ${move.san}: échec à la découverte annoncé à tort`);
        }
        if (theme === "une menace sur une pièce adverse" && !squares.some((sq) => { const p = after0(fen, move).get(sq); return p && p.color !== move.color && p.type !== "k" && after0(fen, move).attackers(sq, move.color).includes(move.to); })) {
          bad.push(`${fen} ${move.san}: menace annoncée sur aucune pièce`);
        }
        if (theme === "une fourchette") {
          themes++;
          const after = new Chess(fen);
          after.move(move);
          const victims = squares.filter((sq) => {
            const piece = after.get(sq);
            return piece && piece.color !== move.color && after.attackers(sq, move.color).includes(move.to);
          });
          if (victims.length < 2) bad.push(`${fen} ${move.san}: fourchette annoncée, ${victims.length} cible(s)`);
        }
      }
    }
    expect(themes).toBeGreaterThan(0);
    expect(bad.slice(0, 8)).toEqual([]);
  }, process.env.COACH_GAMES ? 3_600_000 : 120_000);

  it("lineWalkthrough ne produit ni texte vide ni résidu technique", () => {
    const bad: string[] = [];
    const squares = "abcdefgh".split("").flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square));
    for (const fen of fens.slice(0, 150)) {
      const chess = new Chess(fen);
      const line: string[] = [];
      for (let i = 0; i < 6 && !chess.isGameOver(); i++) {
        const moves = chess.moves({ verbose: true });
        const m = moves.find((candidate) => candidate.captured) ?? moves[0];
        chess.move(m);
        line.push(`${m.from}${m.to}${m.promotion ?? ""}`);
      }
      for (const opponentFirst of [false, true]) {
        for (const step of lineWalkthrough(fen, line, 0, { opponentFirst }) ?? []) {
          if (!step.text.trim() || /undefined|NaN|\[object/.test(step.text) || /\n\s*\n/.test(step.text)) bad.push(`${fen} ${step.uci}: ${step.text}`);
          const agreement = step.text.match(/\b(ta|sa|une|la) (pion|cavalier|fou|roi)\b|\b(ton|son|un|le) (tour|dame)\b/);
          if (agreement) bad.push(`${fen} accord « ${agreement[0]} » : ${step.text}`);
        }
        const steps = lineWalkthrough(fen, line, 150, { opponentFirst }) ?? [];
        const last = steps[steps.length - 1];
        const cited = last?.text.match(/pions? passés? en ([a-h][1-8])(?: et ([a-h][1-8]))?/);
        const kingClaim = last?.text.match(/le roi adverse en ([a-h][1-8]) n’a plus aucun pion/);
        if (kingClaim) {
          const final = new Chess(last.fen);
          const k = final.get(kingClaim[1] as Square);
          const heavy = squares.some((sq) => { const p = final.get(sq); return p && k && p.color !== k.color && (p.type === "q" || p.type === "r"); });
          const shield = squares.some((sq) => { const p = final.get(sq); return p && k && p.type === "p" && p.color === k.color && Math.abs(sq.charCodeAt(0) - kingClaim[1].charCodeAt(0)) <= 1 && (k.color === "w" ? Number(sq[1]) > Number(kingClaim[1][1]) : Number(sq[1]) < Number(kingClaim[1][1])); });
          if (k?.type !== "k" || !heavy || shield) bad.push(`${fen} roi exposé cité en ${kingClaim[1]} à tort`);
        }
        const fileClaim = last?.text.match(/la colonne ([a-h]) est ouverte/);
        if (fileClaim && squares.some((sq) => sq[0] === fileClaim[1] && new Chess(last.fen).get(sq)?.type === "p")) bad.push(`${fen} colonne ${fileClaim[1]} citée ouverte avec un pion`);
        if (cited) {
          const final = new Chess(last.fen);
          for (const sq of cited.slice(1).filter(Boolean)) if (final.get(sq as Square)?.type !== "p") bad.push(`${fen} pion passé cité en ${sq} sans pion`);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, process.env.COACH_GAMES ? 3_600_000 : 120_000);
});
