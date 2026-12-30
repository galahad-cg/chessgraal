/** Explanation of the solution and tactical themes of the combination. */
import { Chess, type Move, type Square } from "chess.js";
import { detectExtraMotifs } from "../tacticalExtra";
import type { TacticThemeId } from "../tacticThemes";
import { capturedDefender, deflectionText, exchangeResult, guardLeft, guardTaken, lineDeflection, lineDiscovery, lineDoubleCheck, lineFork, lineIntermezzo, lineSkewer, type Deflection } from "../deflection";
import { lineTrapped } from "../trappedPiece";
import { endgameNote } from "../endgameNotes";
import { ENDGAME_PIECES, endgameIdea, kingErrand, passedPawnPush } from "../endgameIdea";
import { firstMatingSquare, legalMoves } from "../legalMoves";
import type { TacticalMotif } from "../types";
import { afterMoves, definite, describePiece, feminine, finding, type Finding, inFrench, KING_WEIGHT, L, materialOf, materialPoints, MAX_LINE_PLIES, parseUci, PIECE_ARTICLES, PIECE_NAMES, PIECE_POSSESSIVES, PIECE_VALUES, pick, piecesAlongRay, playUci, quietLines, replayLine, SLIDER_DIRECTIONS, SQUARES, theirs, withTurn } from "./core";
import { deflectionWeight, firstMoverGain, passedPawns } from "./line";
import { describeThreatFindings, pinNote, rankFindings } from "./rejected";
import { captureReason, FILES, pawnCanChase } from "./reply";
import { aboutOpponent } from "./theme";

/** The motif as a clause without a capital, in the active language (the label saved by the analysis is always in French). */
function motifText(motif: TacticalMotif): string {
  const english: Record<string, string> = {
    "discovered-attack": "possible discovered attack",
    "trapped-piece": "possible trapped piece",
    "back-rank-mate": "back-rank mate",
    "back-rank-threat": "back-rank mate threat",
  };
  return inFrench() || !english[motif.type] ? motif.label.charAt(0).toLowerCase() + motif.label.slice(1) : english[motif.type];
}

/*Player's material loss in the engine line
 (the opponent plays first); a list of moves without a conclusion would teach nothing. */
export function lineContinuation(candidateFen: string, pv: string[], playerCaptured?: string): string | null {
  const swing = firstMoverGain(candidateFen, pv, -(playerCaptured ? PIECE_VALUES[playerCaptured as keyof typeof PIECE_VALUES] ?? 0 : 0));
  return swing ? `${afterMoves(swing.moves, candidateFen, L("après ta réponse", "after your reply"))}, ${L("tu perds", "you lose")} ${materialPoints(swing.gain)}` : null;
}

/**
 * What the opponent's mistake offers the player, said plainly: “You can now win a bishop.” `fen` is the position after their move,
 * `pv` the engine line (the player opens). The piece is named when it is worth the net gain; otherwise the gain is counted in points. Forced mate: “force mate in N”.
 */
export function concession(fen: string, pv: string[]): string | null {
  try {
    const mate = lineMate(fen, pv);
    if (mate) return L(`Tu peux maintenant forcer le mat en ${mate}.`, `You can now force mate in ${mate}.`);
    const swing = firstMoverGain(fen, pv);
    const line = swing ? replayLine(fen, pv.slice(0, MAX_LINE_PLIES)) : null;
    if (!swing || !line) return null;
    // The player's captures up to the moment the gain is secured: the most expensive is the piece won.
    const taken = line.slice(0, swing.moves * 2 - 1).filter((move, index) => index % 2 === 0 && move.captured);
    const prey = [...taken].sort((a, b) => PIECE_VALUES[b.captured!] - PIECE_VALUES[a.captured!])[0];
    const piece = prey?.captured;
    if (piece && PIECE_VALUES[piece] === swing.gain) {
      const named = `${PIECE_ARTICLES[piece]} ${PIECE_NAMES[piece]}`;
      // Pinned piece that the player's first move has just pressed (without taking it): it is the path to the gain, said like chess.com.
      const first = line[0];
      const afterFirst = new Chess(first.after);
      const target = afterFirst.get(prey.to);
      const pin = prey !== first && target?.type === piece && afterFirst.attackers(prey.to, first.color).includes(first.to)
        ? pinNote(afterFirst, prey.to, target.color, first.to) : "";
      return pin
        ? L(`Tu peux maintenant gagner ${named}${pin.replace(/^,/, "")} : ${first.san} augmente la pression.`, `You can now win ${named}${pin.replace(/^,/, "")}: ${first.san} increases the pressure.`)
        : L(`Tu peux maintenant gagner ${named}.`, `You can now win ${named}.`);
    }
    return L(`Tu peux maintenant gagner ${materialPoints(swing.gain)}.`, `You can now win ${materialPoints(swing.gain)}.`);
  } catch {
    return null;
  }
}

/** Squares of the pieces (except the king) of `me` that are attacked and poorly protected, or attacked by a piece of lesser value. */
function threatenedSquares(chess: Chess, me: "w" | "b"): Square[] {
  const opponent = me === "w" ? "b" : "w";
  return SQUARES.filter((square) => {
    const piece = chess.get(square);
    if (!piece || piece.color !== me || piece.type === "k") return false;
    const attackers = chess.attackers(square, opponent);
    if (!attackers.length) return false;
    const cheapest = Math.min(...attackers.map((from) => PIECE_VALUES[chess.get(from)?.type ?? "k"]));
    return chess.attackers(square, me).length === 0 || cheapest < PIECE_VALUES[piece.type];
  });
}

/** Pieces that `attacker`, to move, would win: attacked by a cheaper one, or more often than they are defended. */
function winnableSquares(chess: Chess, attacker: "w" | "b"): Square[] {
  return SQUARES.filter((square) => {
    const piece = chess.get(square);
    if (!piece || piece.color === attacker || piece.type === "k") return false;
    return chess.attackers(square, attacker).some((from) => PIECE_VALUES[chess.get(from)!.type] < PIECE_VALUES[piece.type] || captureReason(chess, square, attacker, from) !== null);
  });
}

/**
 * Does the reply `uci`, played on `fen`, threaten something: a check, a capture that wins material, a piece newly left to take,
 * a mate in view? `exchangeSquare`: where the move before it captured; taking back there only completes the exchange.
 */
export function replyThreatens(fen: string, uci: string, exchangeSquare: string | null = null): boolean {
  const parts = parseUci(uci);
  if (!parts) return false;
  try {
    const before = new Chess(fen);
    const chess = new Chess(fen);
    const move = chess.move(parts);
    if (!move) return false;
    if (chess.isCheck() || move.promotion) return true;
    if (move.captured && move.to !== exchangeSquare && (PIECE_VALUES[move.captured] > PIECE_VALUES[move.piece] || captureReason(before, move.to, move.color, move.from))) return true;
    const already = new Set(winnableSquares(before, move.color));
    return winnableSquares(withTurn(chess.fen(), move.color), move.color).some((square) => !already.has(square))
      || mateThreatSquare(chess.fen(), move.color === "w" ? "b" : "w") !== null;
  } catch {
    return false;
  }
}

/**
 * Why `bestUci` is the best move: mate, piece brought to safety, capture (free or not), threats created
 * (fork, pin…) and material gain in the engine line; failing that, the honest finding of a positional move.
 */
/** `neutral`: any move (not necessarily the best) — no fallback sentence claiming the engine judges it the soundest. */
/** `exchangeSquare`: square where the previous move has just captured; a capture on the same square continues the exchange. */
export function solutionExplanation(fen: string, bestUci: string, pv?: string[], neutral = false, exchangeSquare: string | null = null): string | null {
  const text = boardExplanation(fen, bestUci, pv, neutral, exchangeSquare);
  // A written explanation replaces the reasons read from the board; the move and its capture stay.
  const note = endgameNote(fen, bestUci);
  const colon = L(" : ", ": ");
  return text && note ? `${text.split(colon)[0].replace(/\.$/, "")}${colon}${note}.` : text;
}

function boardExplanation(fen: string, bestUci: string, pv: string[] | undefined, neutral: boolean, exchangeSquare: string | null): string | null {
  const parts = parseUci(bestUci);
  if (!parts) return null;
  try {
    const before = new Chess(fen);
    const me = before.turn();
    const threatened = threatenedSquares(before, me);
    const chess = new Chess(fen);
    const move = chess.move(parts);
    if (!move) return null;
    const colon = L(" : ", ": ");
    if (chess.isCheckmate()) return smotheredMate(chess, move) ? L(`${move.san.replace("#", "")} : mat étouffé, le roi est muré par ses propres pièces.`, `${move.san.replace("#", "")}: smothered mate, the king is walled in by its own pieces.`)
      : finalMate(fen, [bestUci])?.includes("back-rank") ? L(`${move.san.replace("#", "")} : mat du couloir, le roi est enfermé derrière ses propres pièces.`, `${move.san.replace("#", "")}: back-rank mate, the king is shut in behind its own pieces.`)
      : L(`${move.san.replace("#", "")} : échec et mat.`, `${move.san.replace("#", "")}: checkmate.`);
    const findings: Finding[] = [];
    const motif = pv?.[0] === bestUci ? motifLine(fen, pv) : [bestUci];
    const { attraction, intermezzo } = pv?.[0] === bestUci ? walkCombination(fen, pv, exchangeSquare) : { attraction: null, intermezzo: null };
    if (intermezzo) {
      const name = PIECE_NAMES[intermezzo.piece];
      const target = `${definite(intermezzo.piece)} ${name} en ${intermezzo.square}`;
      const [fr, en] = intermezzo.first === "move"
        ? [`${target} peut attendre, ${feminine(intermezzo.piece) ? "elle" : "il"} se prendra ensuite`, `the ${name} on ${intermezzo.square} can wait, it will be taken afterwards`]
        : intermezzo.first === "capture"
          ? [`cette prise d’abord, ${target} se prendra ensuite`, `this capture first, the ${name} on ${intermezzo.square} will be taken afterwards`]
          : [`l’échec d’abord, ${target} se prendra ensuite`, `check first, the ${name} on ${intermezzo.square} will be taken afterwards`];
      if (intermezzo.unnamed) findings.push(finding("tactic", L(fr, en), PIECE_VALUES[intermezzo.piece] + 1));
      else if (intermezzo.later) {
        const [whatFr, whatEn] = intermezzo.first === "move" ? ["", ""] : intermezzo.first === "capture" ? [" : cette prise", ": this capture"] : [" : l’échec", ": the check"];
        findings.push(finding("tactic", L(`ensuite ${intermezzo.later}, coup intermédiaire${whatFr} avant de reprendre ${target}`, `then ${intermezzo.later}, intermediate move${whatEn} before taking back the ${name} on ${intermezzo.square}`), 15));
      } else findings.push(finding("tactic", L(`coup intermédiaire : ${fr}`, `intermediate move: ${en}`), Infinity));
    }
    if (attraction) {
      const type = attraction.piece;
      const article = definite(type);
      const [fr, en] = attraction.exchange ? ["la reprise", "the recapture"] : ["sacrifice qui", "sacrifice that"];
      // The intermediate move's text already says "l’échec d’abord": the check on the lured king is then called an attack.
      const [hitFr, hitEn] = attraction.san.endsWith("#") ? [`${article} met mat`, "mates it"] : !attraction.check ? [`${article} frappe ensuite`, "then strikes it"]
        : intermezzo && !intermezzo.first ? ["l’attaque", "attacks it"] : ["le met en échec", "checks it"];
      const [laterFr, laterEn] = attraction.later ? [`ensuite ${attraction.later}, `, `then ${attraction.later}, `] : ["", ""];
      findings.push(finding("tactic", L(`${laterFr}${fr} attire ${article} ${PIECE_NAMES[type]} adverse en ${attraction.square}, où ${attraction.san} ${hitFr}`, `${laterEn}${en} lures the enemy ${PIECE_NAMES[type]} to ${attraction.square}, where ${attraction.san} ${hitEn}`), 20));
    }
    // Once mated, a pinned piece is worth naming only for the mating piece it cannot take.
    const held = [pv?.[0] === bestUci ? heldPin(fen, motif, pv.length <= MOTIF_PLIES) : null].find((pin) => pin && (pin.target || !pin.san.endsWith("#"))) ?? null;
    const pinFinding = held ? finding("tactic", heldPinText(held), held.ply ? 13 : held.told ? 110 : PIECE_VALUES[held.piece] + 2) : null;
    // A line that ends in mate is said as such: the pawn taken on the way is not the reason for the move.
    const mateIn = pv?.[0] === bestUci ? lineMate(fen, pv) : null;
    if (mateIn) {
      const said = pinFinding ? [...findings, pinFinding] : findings;
      const kinds = finalMate(fen, pv!) ?? [];
      const kind = kinds.includes("back-rank") ? L(" (mat du couloir)", " (back-rank mate)") : kinds.includes("smothered") ? L(" (mat étouffé)", " (smothered mate)") : "";
      return `${move.san} ${L("force le mat en", "forces mate in")} ${mateIn}${kind}${said.length ? `${colon}${said.map((item) => item.text).join(" ; ")}` : ""}.`;
    }
    // Defensive move: the opponent was mating on the next move, they no longer can (a check only delays the threat).
    const mateThreat = before.isCheck() || chess.isCheck() ? null : mateThreatSquare(fen, me);
    if (mateThreat && !mateThreatSquare(chess.fen(), me)) findings.push(finding("tactic", L(`pare la menace de mat en ${mateThreat}`, `parries the mate threat on ${mateThreat}`), 50));
    const threatenedAfter = threatenedSquares(chess, me);
    const saved = threatened.map((square) => (square === move.from ? move.to : square)).filter((square) => chess.get(square)?.color === me && !threatenedAfter.includes(square));
    // The piece played is named without a square: its arrival square would suggest it was already threatened there.
    // Only one piece was threatening: we name it, unless the move has just taken it.
    const sources = [...new Set(threatened.filter((square) => saved.includes(square === move.from ? move.to : square)).flatMap((square) => before.attackers(square, me === "w" ? "b" : "w")))];
    const source = sources.length === 1 && sources[0] !== move.to ? before.get(sources[0])!.type : null;
    const safeFrom = source ? L(` de ${theirs(source)} ${PIECE_NAMES[source]}`, ` from ${theirs(source)} ${PIECE_NAMES[source]}`) : "";
    // Taking the only piece that was threatening is not “bringing to safety”: the capture is already said.
    const tookThreat = sources.length > 0 && sources.every((square) => square === move.to);
    if (saved.length && !tookThreat) {
      const savedNames = saved.map((square) => { const { type } = chess.get(square)!; return square === move.to ? `${PIECE_POSSESSIVES[type]} ${PIECE_NAMES[type]}` : describePiece(type, square); }).join(L(" et ", " and "));
      findings.push(finding("saved", L(`met ${savedNames} à l'abri${safeFrom}`, `moves ${savedNames} to safety${safeFrom}`), Math.max(...saved.map((square) => PIECE_VALUES[chess.get(square)!.type])) + 1));
    }
    const reason = move.captured && !move.isEnPassant() ? captureReason(before, move.to, move.color, move.from) : null;
    // A piece with no defender: “to capture a knight” already says it, the count teaches nothing more.
    if (reason && !(reason.plain && reason.defenders === 0)) findings.push(finding("capture", aboutOpponent(`${reason.text[0].toLowerCase()}${reason.text.slice(1)}`), Infinity));
    // A pinned pawn is said only when it is also attacked (“menace son pion…, cloué”): a bare pin on a pawn gives nothing to exploit.
    const barePawnPin = (text: string) => text.startsWith(L("ton pion", "your pawn")) && /est cloué|is pinned/.test(text);
    findings.push(...describeThreatFindings(chess, move.to, move.color).filter(({ text }) => !barePawnPin(text)).map((item) => ({ ...item, text: aboutOpponent(item.text) })));
    if (pinFinding && held && !findings.some(({ text }) => /cloué|pinned/.test(text))) {
      // The piece already threatened right now (“menace sa dame f5”) is said pinned in the same breath.
      const named = `${theirs(held.piece)} ${PIECE_NAMES[held.piece]} ${held.square}`;
      const threat = !held.ply && !held.target ? findings.find(({ text }) => text.endsWith(named)) : undefined;
      if (threat) threat.text += L(`, cloué${feminine(held.piece)} contre son roi`, ", pinned to their king");
      else findings.push(pinFinding);
    }
    const played = { san: move.san, uci: bestUci, color: move.color, fenBefore: fen, fenAfter: chess.fen(), moveNumber: 0 };
    // A threat of mate that the reply cancels by taking the piece is not the reason for the move.
    const cancelled = pv?.[0] === bestUci && takesBack(pv);
    for (const extra of detectExtraMotifs(played, before, chess)) if (!(cancelled && extra.type === "back-rank-threat") && !((extra.type === "discovered-attack" || extra.type === "trapped-piece") && pv?.[0] === bestUci && pv.length > 2)) findings.push(finding("tactic", motifText(extra), 3));
    const deflection = lineDeflection(fen, motif);
    if (deflection) findings.push(finding("tactic", deflectionText(deflection, "son", Boolean(move.captured)), deflectionWeight(deflection)));
    // A skewer the line plays out, said with the move that lines it up (one the threats of the first move already tell is not repeated).
    const skewer = pv?.[0] === bestUci && !findings.some(({ text }) => /enfilade|skewer/.test(text)) ? lineSkewer(fen, motif) : null;
    if (skewer?.aim) {
      const { aim, front, blow } = skewer;
      const [first, last] = [front.piece, blow.captured!];
      const ahead = L(`${theirs(first)} ${PIECE_NAMES[first]} ${front.from}`, `their ${PIECE_NAMES[first]} on ${front.from}`);
      const behind = L(`${theirs(last)} ${PIECE_NAMES[last]} ${blow.to} attaqué${feminine(last)}`, `their ${PIECE_NAMES[last]} on ${blow.to} attacked`);
      // The king a lure has just drawn is said skewered in the same breath.
      const lured = attraction?.san === aim.san && first === "k" ? findings.find(({ text }) => text.includes(` ${aim.san} `)) : undefined;
      if (lured) lured.text += L(`, en enfilade devant ${theirs(last)} ${PIECE_NAMES[last]} ${blow.to}`, `, skewering it in front of their ${PIECE_NAMES[last]} on ${blow.to}`);
      else if (skewer.ply === 2) {
        // The first move lines it up: said like the skewers its threats tell. The capture it makes possible is no intermediate move.
        const postponed = intermezzo?.square === blow.to ? findings.findIndex(({ text }) => PUT_OFF.test(text)) : -1;
        const weight = postponed >= 0 ? findings.splice(postponed, 1)[0].weight : PIECE_VALUES[last] + 2;
        findings.push(finding("tactic", L(`${ahead} doit s’écarter et laisser ${behind} (enfilade)`, `${ahead} must move away and leave ${behind} (skewer)`), weight));
      }
      else {
        const named = findings.some(({ text }) => text.includes(` ${aim.san}`));
        const then = findings.some(({ text }) => text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
        findings.push(finding("tactic", `${named ? "" : `${then} ${aim.san}, `}${L(`enfilade : ${ahead} doit s’écarter et laisser ${behind}`, `skewer: ${ahead} must move away and leave ${behind}`)}`, PIECE_VALUES[last] + 2));
      }
    }
    // Otherwise a guard left or taken further on in the line, said with the move that drives it away or takes it (a promotion without capture is not told).
    const left = deflection || pv?.[0] !== bestUci ? null : (guardLeft(fen, motif) ?? guardTaken(fen, motif));
    // A skewer of the first move is said with the piece the move already threatens (“menace sa dame e3, qui doit s’écarter…”),
    // and above the piece it saves when it hits the king.
    const skewerParts = inFrench() ? /^(.+) (doit (?:prendre ou )?s’écarter et laisser .+ \(enfilade\))$/ : /^(.+) (must (?:capture or )?move away and leave .+ \(skewer\))$/;
    const skewered = findings.find(({ text }) => skewerParts.test(text));
    if (skewered) {
      const [, ahead, rest] = skewerParts.exec(skewered.text)!;
      const threat = findings.find((item) => item !== skewered && /^(menace|threatens) /.test(item.text) && item.text.endsWith(` ${ahead}`));
      if (threat) {
        threat.text += L(`, qui ${rest}`, `, which ${rest}`);
        threat.weight = Math.max(threat.weight, skewered.weight);
        findings.splice(findings.indexOf(skewered), 1);
      } else if (/^(son roi|their king)/.test(ahead)) skewered.weight = Math.max(skewered.weight, KING_WEIGHT + 4);
      // The capture the skewer wins is no intermediate move.
      const postponed = intermezzo && new RegExp(` (on )?${intermezzo.square} attaqu|${intermezzo.square} attacked`).test(rest)
        ? findings.findIndex(({ text }) => PUT_OFF.test(text)) : -1;
      if (postponed >= 0) {
        const kept = threat ?? skewered;
        kept.weight = Math.max(kept.weight, findings[postponed].weight);
        findings.splice(postponed, 1);
      }
    }
    // A fork that wins one of its targets in the line: it is the idea of the move, before the capture made on the way or a check called intermediate.
    const forked = pv?.[0] === bestUci ? lineFork(fen, motif) : null;
    const forkTold = forked?.cashed && !(skewer?.aim && skewer.aim.san === forked.fork.san) ? forked : null;
    if (forkTold) {
      const { fork, targets, ply } = forkTold;
      const type = fork.promotion ?? fork.piece;
      const and = L(" et ", " and ");
      const list = (of: typeof targets) => {
        const names = of.map((target) => `${theirs(target.type)} ${PIECE_NAMES[target.type]}${target.type === "k" ? "" : L(` ${target.square}`, ` on ${target.square}`)}`);
        return names.length > 2 ? `${names.slice(0, -1).join(", ")}${and}${names[names.length - 1]}` : names.join(and);
      };
      const text = L(`fourchette ${feminine(type) ? "de la" : "du"} ${PIECE_NAMES[type]}, qui attaque ${list(targets)}`, `fork by the ${PIECE_NAMES[type]}, attacking ${list(targets)}`);
      // The piece a lure has just drawn is said forked in the same breath.
      const lured = ply && attraction?.san === fork.san && targets.some(({ square }) => square === attraction.square) ? findings.find((item) => item.text.includes(` ${fork.san} `)) : undefined;
      if (lured) {
        const others = list(targets.filter(({ square }) => square !== attraction!.square));
        lured.text += L(`, en fourchette avec ${others}`, `, forking it with ${others}`);
      } else if (ply) {
        const then = findings.some((item) => item.text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
        findings.push(finding("tactic", `${then} ${fork.san}, ${text}`, 18));
      } else {
        const known = findings.findIndex((item) => /^(fourchette|fork)/.test(item.text));
        if (known >= 0) findings.splice(known, 1);
        for (const item of findings) item.weight = Math.min(item.weight, 100);
        findings.push(finding("tactic", text, 200));
      }
    }
    // The same blow, already told as a skewer or a fork, is not told again as a deflection.
    if (left && (left.deflection.blow.captured || left.deflection.mate) && !(skewer?.aim && left.deflection.blow.to === skewer.blow.to) && left.deflection.blow.to !== forkTold?.cashed) {
      const { lure, blow, check, mate } = left.deflection;
      // The check that strikes a lured king is the one that drives it away: said in the same breath as the attraction.
      const lured = attraction && check && !mate && left.ply && attraction.san === lure.san ? findings.find(({ text }) => text.includes(` ${lure.san} `)) : undefined;
      if (lured) lured.text += L(` et lui fait lâcher ${theirs(blow.captured!)} ${PIECE_NAMES[blow.captured!]} ${blow.to}`, ` and makes it let go of their ${PIECE_NAMES[blow.captured!]} ${blow.to}`);
      else {
        // A later move another finding already names is not said again: “the capture on h6” refers to it.
        const named = left.ply > 0 && findings.some(({ text }) => text.includes(` ${lure.san}`));
        const then = findings.some(({ text }) => text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
        const later = left.ply && !named ? `${then} ${lure.san}, ` : "";
        findings.push(finding("tactic", `${later}${deflectionText(left.deflection, "son", named || (!left.ply && Boolean(move.captured)))}`, deflectionWeight(left.deflection)));
      }
    }
    // “L’échec d’abord…” only says when the capture comes: the motif that explains why it works is enough.
    // Nor is a later move told twice, once as a lure and once as an intermediate move.
    const lureToo = intermezzo?.later && attraction?.later === intermezzo.later;
    if (lureToo || intermezzo?.unnamed && (attraction || findings.some(({ text }) => /découverte|discovered/.test(text)) || [deflection?.blow.to, left?.deflection.blow.to, forkTold?.cashed].includes(intermezzo.square))) {
      const at = findings.findIndex(({ text }) => PUT_OFF.test(text) || (lureToo && /, (coup intermédiaire|intermediate move)/.test(text)));
      if (at >= 0) findings.splice(at, 1);
    }
    // A double or discovered check is why the target cannot be saved: said with the fork, the threat or the lure it goes with; a discovered
    // attack names the piece whose line opens and what it aims at. All come before the capture made on the way.
    const strike = pv?.[0] === bestUci ? uncovering(fen, motif) : null;
    if (strike) {
      const { san, to, ply, label, alone, own, hosts } = strike;
      const at = ply ? -1 : findings.findIndex(({ text }) => own.test(text));
      const known = at >= 0 ? findings.splice(at, 1)[0] : null;
      const host = findings.find(({ text }) => ply ? text.includes(` ${san}`) && !/^(après|after) /.test(text) : hosts?.test(text));
      const added = strike.by && strike.target && host?.text.includes(strike.target) ? strike.by : label;
      // “le met en échec, avec double échec”: the check is said once.
      if (host && !strike.attack) host.text = host.text.replace(/ (l[ea]) met en échec$/, " $1 frappe ensuite").replace(/ checks it$/, " then strikes it");
      if (host) host.text += L(`, avec ${added}`, `, with ${added}`);
      if (!ply) {
        for (const item of findings) if (item.kind === "capture") item.weight = Math.min(item.weight, 100);
        if (host) host.weight = Math.max(host.weight, 120);
        else findings.push(finding("tactic", known && !strike.attack ? known.text : alone, 120));
      } else if (!host && ply <= 4) {
        // The capture put off is this very move: told once.
        const same = intermezzo?.unnamed && intermezzo.square === to ? findings.findIndex(({ text }) => PUT_OFF.test(text)) : -1;
        if (same >= 0) findings.splice(same, 1);
        // An earlier move of the line keeps its place before this one.
        const earlier = findings.filter(({ text }) => /^(ensuite|then) /.test(text)).map(({ weight }) => weight - 0.5);
        const then = findings.some(({ text }) => text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
        findings.push(finding("tactic", `${then} ${san}, ${alone}`, Math.min(strike.attack ? 16 : 14, ...earlier)));
      }
    }
    // The pin is what makes the move possible: it comes before the capture made on the way, or is said with the fork or discovery it allows.
    if (pinFinding && held?.told && !held.ply) {
      const host = held.target ? findings.find(({ text }) => /^(fourchette|fork|attaque à la découverte|discovered attack|échec à la découverte|discovered check) ?/.test(text)) : undefined;
      // The reason of the capture may already name the pinned guard: it is said once, with the fork.
      const own = findings.findIndex((item) => item === pinFinding || (item !== host && item.text.includes(held.square) && /cloué|pinned/.test(item.text)));
      if (host && own >= 0) {
        findings.splice(own, 1);
        const name = `${theirs(held.piece)} ${PIECE_NAMES[held.piece]} ${held.square}`;
        host.text += L(` (${name}, cloué${feminine(held.piece)}, ne peut pas ${feminine(held.target!.piece) ? "la" : "le"} prendre)`, ` (${name}, pinned, cannot take it)`);
      }
      const shown = host ?? findings.find((item) => item === pinFinding || (item.text.includes(held.square) && /cloué|pinned/.test(item.text) && item.kind !== "capture"));
      if (shown) {
        shown.weight = Math.max(shown.weight, 110);
        for (const item of findings) if (item.kind === "capture") item.weight = Math.min(item.weight, 100);
      }
    }
    // A piece with no safe square left is why the threat wins it: said in the same breath as the threat, before the capture made on the way.
    const caged = pv?.[0] === bestUci ? lineTrapped(fen, motif, pv.length <= MOTIF_PLIES) : null;
    if (caged) {
      const name = `${theirs(caged.piece)} ${PIECE_NAMES[caged.piece]} ${caged.square}`;
      const she = feminine(caged.piece);
      const why = L(`piégé${she} : ${she ? "elle" : "il"} n’a plus de case sûre`, "trapped: it has no safe square left");
      // A capture put off: the trap is why it can wait.
      const waiting = findings.find(({ text }) => PUT_OFF.test(text) && text.includes(L(` en ${caged.square} `, ` on ${caged.square} `)));
      if (waiting) {
        waiting.text += L(`, car ${she ? "elle" : "il"} est piégé${she}`, ", as it is trapped");
      } else if (!caged.ply) {
        // Moving away is what it cannot do: the skewer that supposed it does is dropped.
        const threat = findings.find(({ text }) => text === L(`menace ${name}`, `threatens ${name}`) || text.startsWith(L(`menace ${name}, qui doit`, `threatens ${name}, which must`)));
        if (threat) {
          threat.text = `${L("menace", "threatens")} ${name}, ${why}`;
          threat.weight = Math.max(threat.weight, 110);
        } else findings.push(finding("tactic", `${name} ${L("est", "is")} ${why}`, 110));
        for (const item of findings) if (item.kind === "capture") item.weight = Math.min(item.weight, 100);
      } else {
        const then = findings.some(({ text }) => text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
        const when = caged.ply > 2 ? L(`${caged.ply / 2} coups plus tard,`, `${caged.ply / 2} moves later,`) : then;
        findings.push(finding("tactic", `${when} ${caged.san}, ${name} ${L("est", "is")} ${why}`, 14));
      }
    }
    // A pawn that queens further on is the point of the moves before it: said unless another idea already names that move.
    const queening = pv?.[0] === bestUci ? laterPromotion(fen, motif) : null;
    if (queening && !findings.some(({ text }) => text.includes(` ${queening.san}`))) {
      const then = findings.some(({ text }) => text.includes("ensuite")) ? L("puis", "then") : L("ensuite", "then");
      // A pawn brought to safety on its way to promotion: the promotion says it better.
      const kept = findings.findIndex(({ kind, text }) => kind === "saved" && /^(met ton pion|moves your pawn)\b(?!.* (et|and) )/.test(text));
      if (kept >= 0) findings.splice(kept, 1);
      const when = queening.moves > 1 ? L(`${queening.moves} coups plus tard,`, `${queening.moves} moves later,`) : then;
      findings.push(finding("tactic", L(`${when} ${queening.san}, promotion du pion`, `${when} ${queening.san}, promoting the pawn`), 12));
    }
    const idea = pv?.[0] === bestUci ? endgameIdea(replayLine(fen, motif) ?? [])?.text ?? null : null;
    if (idea) findings.push(finding("tactic", idea, 15));
    // Nothing else explains the move: a king with no pawn left to hide behind is driven by one check after another.
    const checks = pv?.[0] === bestUci && !findings.length ? checksOnBareKing(fen, motif) : 0;
    if (checks >= 2 && fen.split(" ")[0].replace(/[^nbrq]/gi, "").length <= 2) {
      // An active king is no weakness in a bare endgame: only what the checks lead to is worth saying.
      const next = replayLine(fen, motif)?.[checks * 2];
      const prize = next?.captured && next.captured !== "p" ? L(`, puis ${next.san} prend ${definite(next.captured)} ${PIECE_NAMES[next.captured]}`, `, then ${next.san} takes the ${PIECE_NAMES[next.captured]}`) : next?.captured ? L(`, puis ${next.san} prend un pion`, `, then ${next.san} takes a pawn`) : "";
      findings.push(finding("tactic", L(`les échecs s’enchaînent${prize}`, `the checks keep coming${prize}`), 16));
    } else if (checks >= 2) {
      findings.push(finding("tactic", L("son roi exposé n’a plus de pion pour s’abriter, et les échecs s’enchaînent", "their exposed king has no pawn left to shelter it, and the checks keep coming"), 16));
    }
    const swing = pv && pv[0] === bestUci ? firstMoverGain(fen, pv) : null;
    const gain = swing ? `${afterMoves(swing.moves, fen, L("après sa réponse", "after their reply"))}, ${L("tu gagnes", "you win")} ${materialPoints(swing.gain)}` : null;
    if (swing && gain) findings.push(finding("line", gain, swing.gain));
    // The promotion is self-sufficient: the new queen's threat to a pawn is not its reason.
    const reasons = rankFindings(findings).map((item) => item.text).filter((text) => !(move.promotion && /^(menace (son|ses)|threatens their) pions?\b|^threatens their pawns?\b/.test(text)));
    const captured = move.captured ? captureWording(before, chess, move, exchangeSquare === move.to) : "";
    const promotion = move.promotion ? L(` en promouvant en ${PIECE_NAMES[move.promotion]}`, ` promoting to a ${PIECE_NAMES[move.promotion]}`) : "";
    const check = chess.isCheck();
    const purpose = reasons.length ? null : quietPurpose(chess, move);
    // “The best move” is already said by the previous sentence or by “Solution”: only a move with nothing to say keeps a formula.
    if (!reasons.length && (neutral || purpose || captured || check || promotion)) return `${move.san}${captured}${promotion}${purpose ? `${colon}${purpose}` : ""}.`;
    const seed = `${fen}${bestUci}`;
    // Two ideas at most; the material gain remains one, it is what justifies the move.
    const kept = mergeSavedThreat(gain && reasons.indexOf(gain) > 1 ? [reasons[0], gain] : reasons.slice(0, 2));
    const joined = kept.length ? kept.join(" ; ") : pick("quiet-move", quietLines(), seed);
    // “(2 attaquants contre 1 défenseur) ; élimination du défenseur”: the count keeps its number, the word is said once.
    const shown = /élimination du défenseur|defender removal/.test(joined) ? joined.replace(/ (\d+) (défenseurs?|defenders?)\)/, " $1)") : joined;
    // Out of check by a quiet move: that comes first, whatever the move also threatens or wins.
    const parried = before.isCheck() && !move.captured && !move.promotion && !check && kept.length > 0 && !/échec|check/.test(joined) ? L(" pour parer l’échec", " to parry the check") : "";
    // A capture (or promotion) followed by a reason that starts with a verb: “Nxe5 to capture a pawn and puts his knight to safety”, no colon.
    const VERB_START = inFrench() ? /^(met|menace|pare|passe|prend|obtient|entre|pousse|attaque(?! à la découverte)) / : /^(moves|threatens|parries|takes|gets|enters|pushes|attacks) /;
    const joinsWithAnd = Boolean(captured || promotion || parried) && kept.length > 0 && kept.every((reason) => VERB_START.test(reason));
    return `${move.san}${captured}${promotion}${parried}${joinsWithAnd ? L(" et ", " and ") : colon}${shown}.`;
  } catch {
    return null;
  }
}

/** “puts her queen d8 to safety from his bishop; threatens his bishop g5” → “puts her queen d8 to safety from his bishop and threatens it”: the same piece is not named twice. */
function mergeSavedThreat(reasons: string[]): string[] {
  if (!inFrench()) {
    const savedEn = reasons[0]?.match(/^moves .+ to safety from their (bishop|knight|pawn|rook|queen)$/);
    const threatEn = reasons[1]?.match(/^threatens their (\S+) [a-h][1-8]$/);
    return savedEn && threatEn && savedEn[1] === threatEn[1] ? [`${reasons[0]} and threatens it`, ...reasons.slice(2)] : reasons;
  }
  const saved = reasons[0]?.match(/^met .+ à l'abri de (son|sa) (fou|cavalier|pion|tour|dame)$/);
  const threat = reasons[1]?.match(/^menace (?:son|sa) (\S+) [a-h][1-8]$/);
  if (!saved || !threat || saved[2] !== threat[1]) return reasons;
  return [`${reasons[0]} et ${saved[1] === "sa" ? "la" : "le"} menace`, ...reasons.slice(2)];
}

/**
 * How a capture is said: “to recapture the queen” when it exactly restores the material lost (a piece worth more than the deficit is not a "recapture": it falls to the trade / capture wordings),
 * “to trade queens” when the piece taken can be recaptured at equal value, otherwise “to capture a queen”.
 */
function captureWording(before: Chess, after: Chess, move: Move, continuesExchange = false): string {
  const taken = move.captured!;
  // Five recaptures in a row on the same square would not say “to recapture the bishop” five times: we say where the exchange stands.
  if (continuesExchange && !move.isEnPassant()) return L(` pour poursuivre l’échange en ${move.to}`, ` to continue the exchange on ${move.to}`);
  const me = move.color;
  const foe = me === "w" ? "b" : "w";
  const balanceBefore = materialOf(before, me) - materialOf(before, foe);
  if (!move.isEnPassant() && balanceBefore < 0 && balanceBefore + PIECE_VALUES[taken] === 0) return L(` pour reprendre ${definite(taken)} ${PIECE_NAMES[taken]}`, ` to win back the ${PIECE_NAMES[taken]}`);
  if (after.attackers(move.to, foe).length > 0 && PIECE_VALUES[taken] === PIECE_VALUES[move.piece]) {
    return taken === move.piece ? L(` pour échanger les ${PIECE_NAMES[taken]}s`, ` to trade ${PIECE_NAMES[taken]}s`) : L(" pour échanger des pièces de même valeur", " to trade pieces of equal value");
  }
  return L(` pour capturer ${PIECE_ARTICLES[taken]} ${PIECE_NAMES[taken]}`, ` to capture ${PIECE_ARTICLES[taken]} ${PIECE_NAMES[taken]}`);
}

/** Tactical findings recognised by their text (that of `describeThreatFindings`), to sort an exercise by theme. */
const THREAT_THEMES: [RegExp, TacticThemeId][] = [
  [/^(fourchette|fork)/, "fork"],
  [/est cloué|is pinned/, "pin"],
  [/s’écarter et laisser|move away and leave/, "skewer"],
  [/^(double échec|double check)/, "double-check"],
  [/^(échec à la découverte|discovered check)/, "discovered"],
];

/**
 * Tactical themes of the solution `bestUci`: same detectors as `solutionExplanation`, on the first move
 * (the deflection also reads the engine line). A tactic that is born only on the line's second move is not seen.
 */
/** Mate given by a knight to a king surrounded by its own pieces. */
function smotheredMate(after: Chess, move: Move): boolean {
  if (move.piece !== "n") return false;
  const king = after.findPiece({ type: "k", color: after.turn() })[0];
  if (!king) return false;
  const file = king.charCodeAt(0);
  const rank = Number(king[1]);
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const square = `${String.fromCharCode(file + df)}${rank + dr}` as Square;
      if ((!df && !dr) || file + df < 97 || file + df > 104 || rank + dr < 1 || rank + dr > 8) continue;
      if (after.get(square)?.color !== after.turn()) return false;
    }
  }
  return true;
}

/**
 * A pin that already existed is exploited: a piece pinned to its king (it cannot leave the line) is attacked by the piece that has just moved,
 * or taken while another piece guards it. A pin created by the move itself is seen elsewhere (`describeThreatFindings`).
 */
/** Square of the opposing piece whose pin the move exploits, or null. */
function exploitsPin(before: Chess, after: Chess, move: Move): Square | null {
  const foe = move.color === "w" ? "b" : "w";
  const king = before.findPiece({ type: "k", color: foe })[0];
  if (!king) return null;
  for (const direction of SLIDER_DIRECTIONS.q) {
    const [pinned, pinner] = piecesAlongRay(before, king, direction);
    if (!pinned || !pinner || pinned.color !== foe || pinner.color !== move.color || pinned.type === "k" || pinned.type === "p") continue;
    const [df, dr] = direction;
    if (pinner.type !== "q" && pinner.type !== (df && dr ? "b" : "r")) continue;
    if (move.to === pinned.square) {
      // The pinned piece is taken: the pin matters if it was guarded (otherwise it fell anyway).
      if (before.attackers(pinned.square, foe).length > 0) return pinned.square;
      continue;
    }
    // The pinned piece cannot flee: it is attacked by the piece that has just moved, and that attack is worth something.
    const attacked = after.attackers(pinned.square, move.color).includes(move.to);
    // The pinner itself always attacks the piece it pins: only another attacker counts.
    const attackedBefore = before.attackers(pinned.square, move.color).some((square) => square !== pinner.square);
    const guarded = after.attackers(pinned.square, foe).length > 0;
    if (attacked && !attackedBefore && move.to !== pinner.square && (!guarded || PIECE_VALUES[pinned.type] > PIECE_VALUES[move.piece])) return pinned.square;
  }
  return landsOnPinnedGuard(after, move);
}

/** The pinned piece that guards the square where the piece lands: the guard cannot take it, and taking it would have paid (a knight checks under a pinned pawn). */
function landsOnPinnedGuard(after: Chess, move: Move): Square | null {
  const foe = move.color === "w" ? "b" : "w";
  const king = after.findPiece({ type: "k", color: foe })[0];
  if (!king) return null;
  const defended = after.attackers(move.to, move.color).length > 0;
  const captures = new Set(legalMoves(after).filter((option) => option.to === move.to).map((option) => option.from));
  return after.attackers(move.to, foe).find((guard) => {
    const piece = after.get(guard);
    if (!piece || piece.type === "k" || captures.has(guard) || (defended && PIECE_VALUES[piece.type] >= PIECE_VALUES[move.piece])) return false;
    // The guard is pinned to its king by a slider of the side that plays.
    return SLIDER_DIRECTIONS.q.some((direction) => {
      const [first, second] = piecesAlongRay(after, king, direction);
      if (first?.square !== guard || !second || second.color !== move.color) return false;
      return second.type === "q" || second.type === (direction[0] && direction[1] ? "b" : "r");
    });
  }) ?? null;
}

/** Themes of a move of the combination. Simple captures and trapped pieces count only on the first move: further on, they are consequences. */
function moveThemes(before: Chess, after: Chess, move: Move, first: boolean): Set<TacticThemeId> {
  const themes = new Set<TacticThemeId>();
  if (after.isCheckmate()) themes.add("mate");
  if (after.isCheckmate() && smotheredMate(after, move)) themes.add("smothered");
  if (move.promotion) themes.add("promotion");
  if (exploitsPin(before, after, move)) themes.add("pin");
  if (first && move.captured && !move.isEnPassant() && captureReason(before, move.to, move.color, move.from)) themes.add("hanging");
  for (const { text } of describeThreatFindings(after, move.to, move.color)) {
    for (const [pattern, theme] of THREAT_THEMES) if (pattern.test(text)) themes.add(theme);
  }
  const played = { san: move.san, uci: move.lan, color: move.color, fenBefore: before.fen(), fenAfter: after.fen(), moveNumber: 0 };
  for (const motif of detectExtraMotifs(played, before, after)) {
    if (motif.type === "discovered-attack") themes.add("discovered");
    if (motif.type === "trapped-piece" && first) themes.add("trapped");
    if (motif.type === "back-rank-mate" || motif.type === "back-rank-threat") themes.add("back-rank");
  }
  return themes;
}

/** The move exploits the pin of the piece that has just blocked a check; taking that piece must win material, not trade it. */
function pinsCheckAnswer(before: Chess, after: Chess, move: Move, blocker: Square | null): boolean {
  if (!blocker || exploitsPin(before, after, move) !== blocker) return false;
  if (move.to !== blocker) return true;
  const capture = legalMoves(before).find((option) => option.from === move.from && option.to === move.to);
  return !!capture && exchangeResult(new Chess(before.fen()), capture) > 0;
}

/** A deflection, overload or removal further on in the line (after a check or a trade): a theme of the combination, not of its first move. */
function laterDeflections(fen: string, line: string[]): Deflection["kind"][] {
  const kinds: Deflection["kind"][] = [];
  const chess = new Chess(fen);
  for (let ply = 0; ply + 4 < Math.min(line.length, 7); ply += 2) {
    if (!playUci(chess, line[ply]) || !playUci(chess, line[ply + 1])) break;
    const rest = line.slice(ply + 2);
    // Further on, only what the line itself plays counts: not a refutation it avoids.
    const found = lineDeflection(chess.fen(), rest);
    if (found && rest[1]?.startsWith(found.reply.from + found.reply.to) && rest[2]?.startsWith(found.blow.from + found.blow.to)) kinds.push(found.kind);
    if (found?.kind !== "removal" && capturedDefender(chess.fen(), rest)) kinds.push("removal");
  }
  return kinds;
}

/** Moves of the side on the move up to the mate, when the engine line ends with its mate; otherwise null. */
function lineMate(fen: string, line: string[]): number | null {
  const chess = new Chess(fen);
  const me = chess.turn();
  for (const uci of line) if (!playUci(chess, uci)) return null;
  return chess.isCheckmate() && chess.turn() !== me ? Math.ceil(line.length / 2) : null;
}

/** Kinds of mate that end the line of the side on the move, however long the line is; null when it does not end with its mate. */
function finalMate(fen: string, line: string[]): TacticThemeId[] | null {
  if (!lineMate(fen, line)) return null;
  const chess = new Chess(fen);
  for (const uci of line.slice(0, -1)) playUci(chess, uci);
  const before = new Chess(chess.fen());
  const move = playUci(chess, line[line.length - 1]);
  if (!move) return null;
  return [...moveThemes(before, chess, move, false)].filter((theme) => theme === "mate" || theme === "back-rank" || theme === "smothered");
}

/** The reply of the line takes the piece that has just moved. */
const takesBack = (line: string[]): boolean => line.length > 1 && line[1].slice(2, 4) === line[0].slice(2, 4);

/** Square where the opponent of `color` would mate in one move if they had the move on `fen`; null otherwise (or if `color` gives check). */
function mateThreatSquare(fen: string, color: "w" | "b"): Square | null {
  try {
    const chess = withTurn(fen, color === "w" ? "b" : "w");
    if (chess.isCheck()) return null;
    return firstMatingSquare(chess);
  } catch {
    // Illegal position once the move has passed: no threat to read.
  }
  return null;
}

/** Moves of the side playing the combination being examined: we follow the line as long as it forces (check or capture). */
const COMBINATION_MOVES = 3;

/** The attraction found in the line: the piece attracted, its square, and the move that then hits it. */
type Attraction = { square: Square; piece: keyof typeof PIECE_NAMES; san: string; exchange: boolean; check?: boolean; later?: string };

/** What the side starting the line earns from half-move `from` up to `to` (excluded): captures and promotions, whether it mates,
 * and whether it takes the piece standing on `tracked` at half-move `from` (followed as it moves). */
function lineYield(fen: string, line: string[], from: number, to: number, tracked?: Square): { balance: number; mate: boolean; taken: boolean } {
  const chess = new Chess(fen);
  const mover = chess.turn();
  let balance = 0;
  let square = tracked;
  let taken = false;
  for (let ply = 0; ply < Math.min(to, line.length); ply++) {
    const move = playUci(chess, line[ply]);
    if (!move) break;
    if (ply < from) continue;
    const sign = move.color === mover ? 1 : -1;
    balance += sign * ((move.captured ? PIECE_VALUES[move.captured] : 0) + (move.promotion ? PIECE_VALUES[move.promotion] - PIECE_VALUES.p : 0));
    if (square && move.color === mover && move.captured && move.to === square) taken = true;
    else if (square && move.from === square) square = move.to;
    if (chess.isCheckmate()) return { balance, mate: move.color === mover, taken };
  }
  return { balance, mate: false, taken };
}

/** The blow on the lured piece pays off: it mates the lured king, or wins material that also covers what the lure cost; the lured
 * piece itself must fall, unless it is the king, struck by a check that wins material elsewhere (a fork). */
function blowPaysOff(fen: string, line: string[], ply: number, bait: Square, king: boolean): boolean {
  const end = ply + 5;
  const blow = lineYield(fen, line, ply, end, bait);
  if (blow.mate) return king;
  return (king || blow.taken) && blow.balance >= 1 && lineYield(fen, line, 0, end).balance >= 1;
}

/** The enemy piece (not a pawn) that the long-range piece on `square` pins: to its king, or to a piece worth more than both the pinned piece
 * and the pinner, and that cannot take the pinner along the line without loss. */
function pinnedBy(chess: Chess, square: Square): { pinned: Square; behind: keyof typeof PIECE_NAMES } | null {
  const pinner = chess.get(square);
  if (!pinner || (pinner.type !== "q" && pinner.type !== "r" && pinner.type !== "b")) return null;
  for (const direction of SLIDER_DIRECTIONS[pinner.type]) {
    const [pinned, behind] = piecesAlongRay(chess, square, direction);
    if (!pinned || !behind || pinned.color === pinner.color || behind.color === pinner.color || pinned.type === "k" || pinned.type === "p") continue;
    const freeCapture = PIECE_VALUES[pinned.type] <= PIECE_VALUES[pinner.type] || !chess.attackers(square, pinner.color).length;
    if (freeCapture && chess.turn() === pinned.color && legalMoves(chess).some((option) => option.from === pinned.square && option.to === square)) continue;
    if (behind.type === "k" || (PIECE_VALUES[behind.type] > PIECE_VALUES[pinned.type] && PIECE_VALUES[behind.type] > PIECE_VALUES[pinner.type])) return { pinned: pinned.square, behind: behind.type };
  }
  return null;
}

/** Pin set up in the line, to the king or to a piece worth more: the pinned piece is then taken, or has to give itself up for the pinner;
 * the combination wins material or mates. A pin that holds without being cashed: `heldPin`. */
function cashedPin(fen: string, line: string[]): boolean {
  const chess = new Chess(fen);
  const moves: { move: Move; after: Chess }[] = [];
  for (const uci of line.slice(0, COMBINATION_MOVES * 2 + 1)) {
    const move = playUci(chess, uci);
    if (!move) break;
    moves.push({ move, after: new Chess(chess.fen()) });
  }
  return moves.some(({ move, after }, ply) => {
    if (ply % 2) return false;
    const pin = pinnedBy(after, move.to);
    if (!pin) return false;
    const reply = moves[ply + 1]?.move;
    const givesItself = reply?.from === pin.pinned && reply.to === move.to;
    const taken = givesItself || moves.slice(ply + 1, ply + 5).some((later) => later.move.color === move.color && later.move.to === pin.pinned && later.move.captured);
    if (!taken) return false;
    const gain = lineYield(fen, line, 0, ply + 6);
    return gain.mate || gain.balance >= 1;
  });
}

/** A pin to the king that holds after one of the moves of the line: the pinned piece, and the piece of ours it cannot take (or none: it cannot get away). */
type HeldPin = { ply: number; san: string; square: Square; piece: keyof typeof PIECE_NAMES; target?: { square: Square; piece: keyof typeof PIECE_NAMES }; /** The move itself makes the pin tell: it lands under the pinned guard, pins, or attacks the pinned piece. */ told: boolean };

/** Squares a piece attacks, whether or not it may legally move there. */
function attackedBy(chess: Chess, square: Square, color: "w" | "b"): Square[] {
  return SQUARES.filter((target) => chess.attackers(target, color).includes(square));
}

/** A piece is defended, also through the attacker that x-rays it (a queen behind a bishop of the same side). */
function defendedSquare(chess: Chess, square: Square, color: "w" | "b"): boolean {
  if (chess.attackers(square, color).length) return true;
  return chess.attackers(square, color === "w" ? "b" : "w").some((attacker) => {
    if (!["q", "r", "b"].includes(chess.get(attacker)!.type)) return false;
    const without = new Chess(chess.fen());
    without.remove(attacker);
    return without.attackers(square, color).length > 0;
  });
}

/**
 * After a move of the line, an enemy piece pinned to its king either cannot take a piece of ours worth more (or left undefended),
 * or cannot get away from an attacker worth less than itself (or, left undefended, from the pinner it cannot take back).
 * On a `short` line, that of a puzzle, this is Lichess's rule; on an engine line the combination must also win material or mate.
 */
function heldPin(fen: string, line: string[], short: boolean): HeldPin | null {
  const chess = new Chess(fen);
  const me = chess.turn();
  const foe = me === "w" ? "b" : "w";
  const plies = line.slice(0, COMBINATION_MOVES * 2 + 1);
  for (let ply = 0; ply < plies.length; ply++) {
    const move = playUci(chess, plies[ply]);
    if (!move) return null;
    if (ply % 2) continue;
    const king = chess.findPiece({ type: "k", color: foe })[0];
    if (!king) return null;
    const pins: HeldPin[] = [];
    for (const direction of SLIDER_DIRECTIONS.q) {
      const [pinned, pinner] = piecesAlongRay(chess, king, direction);
      if (!pinned || !pinner || pinned.color !== foe || pinner.color !== me) continue;
      if (pinner.type !== "q" && pinner.type !== (direction[0] && direction[1] ? "b" : "r")) continue;
      // The line of the pin, both ways through the king: the pinned piece may still move along it.
      const along = new Set<Square>(SQUARES.filter((square) => {
        const df = square.charCodeAt(0) - king.charCodeAt(0);
        const dr = Number(square[1]) - Number(king[1]);
        return df * direction[1] === dr * direction[0];
      }));
      const reach = attackedBy(chess, pinned.square, foe);
      const held: HeldPin = { ply, san: move.san, square: pinned.square, piece: pinned.type, told: chess.attackers(pinned.square, me).includes(move.to) };
      let pin: HeldPin | null = null;
      {
        const ahead = `${pinned.square[0]}${Number(pinned.square[1]) + (foe === "w" ? 1 : -1)}` as Square;
        const wouldMove = pinned.type === "p"
          ? reach.some((square) => !along.has(square) && chess.get(square)?.color === me) || (!along.has(ahead) && !chess.get(ahead))
          : reach.some((square) => !along.has(square) && chess.get(square)?.color !== foe);
        const caught = chess.attackers(pinned.square, me).some((attacker) => along.has(attacker) && (PIECE_VALUES[pinned.type] > PIECE_VALUES[chess.get(attacker)!.type]
          || (!defendedSquare(chess, pinned.square, foe) && !chess.attackers(attacker, foe).includes(pinned.square) && wouldMove)));
        if (caught) pin = held;
      }
      const spared = pin ? [] : reach.filter((square) => {
        const piece = chess.get(square);
        return piece?.color === me && !along.has(square) && (PIECE_VALUES[piece.type] > PIECE_VALUES[pinned.type] || !defendedSquare(chess, square, me));
      });
      const target = spared.includes(move.to) ? move.to : spared[0];
      if (target) {
        // A pawn it cannot take is named only when that pawn plays on in the line (it takes, or advances): otherwise the pin alone is said.
        const pawn = chess.get(target)!.type === "p";
        pin = !pawn || plies.slice(ply + 1).some((uci, index) => index % 2 === 1 && uci.startsWith(target)) ? { ...held, target: { square: target, piece: chess.get(target)!.type }, told: target === move.to } : held;
      }
      if (!pin) continue;
      const gain = lineYield(fen, line, 0, ply + 6);
      // A pinned piece that cannot get away, at the end of the line: the line stops because it falls.
      if ((short && plies.length > 2) || gain.mate || gain.balance >= 1 || (!pin.target && ply + 2 >= plies.length)) pins.push(pin);
    }
    // The pin the move plays on comes before one that is merely there.
    if (pins.length) return pins.find(({ told }) => told) ?? pins[0];
  }
  return null;
}

/** Lichess's attraction: a piece offered is taken by the king, the queen or a rook, the next move attacks it on that square,
 * and either checks the king there or takes the piece on the move after. On a `short` line, that of a puzzle, the rule is taken as it is. */
function luredAndTaken(fen: string, line: string[], short: boolean): Attraction | null {
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of line) {
    const move = playUci(chess, uci);
    if (!move) break;
    moves.push(move);
  }
  for (let ply = 0; ply + 2 < moves.length; ply += 2) {
    const [bait, reply, blow] = [moves[ply], moves[ply + 1], moves[ply + 2]];
    if (reply.to !== bait.to || !["k", "q", "r"].includes(reply.piece)) continue;
    if (!new Chess(blow.after).attackers(reply.to, blow.color).includes(blow.to)) continue;
    if (reply.piece !== "k" && moves[ply + 4]?.to !== reply.to) continue;
    const lost = PIECE_VALUES[bait.piece] - (bait.captured ? PIECE_VALUES[bait.captured] : 0);
    // In an engine line, a capture that already won material is taken back, not offered: a king recapturing it was not lured to a mere check.
    if (!short && lost < 0 && reply.piece === "k") continue;
    return { square: reply.to, piece: reply.piece, san: blow.san, exchange: lost <= 0, check: reply.piece === "k" || undefined, later: ply ? bait.san : undefined };
  }
  return null;
}

/**
 * Checks in a row that the side to move gives from its first move on, to a king that came out without a pawn beside or in front of it.
 * 0 when that king is still at home or sheltered.
 */
export function checksOnBareKing(fen: string, line: string[]): number {
  const chess = new Chess(fen);
  const foe = chess.turn() === "w" ? "b" : "w";
  const king = chess.findPiece({ type: "k", color: foe })[0];
  if (!king) return 0;
  const forward = foe === "w" ? 1 : -1;
  const [file, rank] = [king.charCodeAt(0), Number(king[1])];
  // Lichess's rule: on its first three ranks, a king with no pawn of its own next to it or just ahead.
  if ((foe === "w" ? rank : 9 - rank) > 3) return 0;
  const shield = [[-1, 0], [1, 0], [-1, forward], [0, forward], [1, forward]].some(([df, dr]) => {
    const square = `${String.fromCharCode(file + df)}${rank + dr}`;
    const piece = /^[a-h][1-8]$/.test(square) ? chess.get(square as Square) : undefined;
    return piece?.type === "p" && piece.color === foe;
  });
  if (shield) return 0;
  let checks = 0;
  for (let ply = 0; ply < line.length; ply++) {
    if (!playUci(chess, line[ply])) break;
    if (ply % 2) continue;
    if (!chess.isCheck()) break;
    checks += 1;
  }
  return checks;
}

/** The first pawn that promotes after the first move of the line, for the side that starts it. */
function laterPromotion(fen: string, line: string[]): { san: string; moves: number } | null {
  const chess = new Chess(fen);
  for (let ply = 0; ply < line.length; ply++) {
    const move = playUci(chess, line[ply]);
    if (!move) return null;
    if (move.promotion && ply % 2 === 0) return ply ? { san: move.san, moves: ply / 2 } : null;
  }
  return null;
}

/** The pin that holds, said from the solver's side: the piece pinned, and what it cannot take. */
function heldPinText(pin: HeldPin): string {
  const after = pin.ply ? L(`après ${pin.san}, `, `after ${pin.san}, `) : "";
  const pinned = `${theirs(pin.piece)} ${PIECE_NAMES[pin.piece]} ${pin.square}`;
  const pinnedFr = `cloué${feminine(pin.piece)} contre son roi`;
  if (!pin.target) return L(`${after}${pinned} est ${pinnedFr}`, `${after}${pinned} is pinned to their king`);
  const target = `${PIECE_POSSESSIVES[pin.target.piece]} ${PIECE_NAMES[pin.target.piece]} ${pin.target.square}`;
  return L(`${after}${pinned}, ${pinnedFr}, ne peut pas prendre ${target}`, `${after}${pinned}, pinned to their king, cannot take ${target}`);
}

/** Motifs of a check that strikes a lured king by themselves. */
const KING_STRIKES = new Set<TacticThemeId>(["fork", "skewer", "discovered", "double-check", "promotion", "mate", "back-rank", "smothered"]);

/** A finding that tells a capture put off, named intermediate move or not. */
const PUT_OFF = /^(coup intermédiaire|intermediate move|l’échec d’abord|check first|cette prise d’abord|this capture first)|peut attendre, |can wait, /;

/** The first double check, discovered check or discovered attack of the line (the double check first on a same move), with its wording:
 * `label` after “avec” (`by` alone when the sentence already names the `target`), `alone` as a sentence of its own, `own` what the first move's threats already say of it, `hosts` what it is said with. */
function uncovering(fen: string, line: string[]): { san: string; to: string; ply: number; attack: boolean; label: string; alone: string; own: RegExp; hosts?: RegExp; by?: string; target?: string } | null {
  const double = lineDoubleCheck(fen, line);
  const found = lineDiscovery(fen, line);
  const discovery = found?.seen ? found : null;
  if (double && !(discovery && discovery.ply < double.ply)) {
    return { san: double.move.san, to: double.move.to, ply: double.ply, attack: false, label: L("double échec", "a double check"),
      alone: L("double échec : seul le roi peut bouger", "double check: only the king can move"), own: /^(double échec|double check)/, hosts: /^(fourchette|fork) / };
  }
  if (!discovery) return null;
  const { move, ply, blow } = discovery;
  const base = { san: move.san, to: move.to, ply, attack: Boolean(blow) };
  if (!blow) {
    return { ...base, label: L("échec à la découverte", "a discovered check"), alone: L("échec à la découverte", "discovered check"),
      own: /^(échec à la découverte|discovered check)/, hosts: /^(fourchette|fork|menace|threatens) / };
  }
  const [slider, target] = [blow.piece, blow.captured!];
  const by = L(`attaque à la découverte de ${PIECE_POSSESSIVES[slider]} ${PIECE_NAMES[slider]} ${blow.from}`, `discovered attack by your ${PIECE_NAMES[slider]} on ${blow.from}`);
  const on = slider === target
    ? L(`${theirs(target) === "sa" ? "la sienne" : "le sien"} en ${blow.to}`, `theirs on ${blow.to}`)
    : L(`${theirs(target)} ${PIECE_NAMES[target]} ${blow.to}`, `their ${PIECE_NAMES[target]} on ${blow.to}`);
  return { ...base, label: L(`${by} sur ${on}`, `${by} against ${on}`), alone: L(`${by} sur ${on}`, `${by} against ${on}`), by, target: blow.to, own: /découverte possible|possible discovered/ };
}

/** The intermediate move of the line: what is slipped in (a check unless `first` says otherwise), before taking `piece` on `square`; `later` when it is not the first move.
 * `unnamed`: a capture merely put off, that the opponent had not just invited: told, but it is not the motif called intermediate move. */
type Intermezzo = { square: Square; piece: keyof typeof PIECE_NAMES; first?: "capture" | "move"; later?: string; unnamed?: boolean };

/**
 * A winning capture already possible before the first move, put off for another capture or a threat, then played once the opponent
 * has answered: the move slipped in earned more than taking at once. The piece on that square must stay put until it falls.
 * `exchangeSquare`: where the opponent has just captured; taking back there counts even when it only evens the material.
 */
function postponedCapture(fen: string, line: string[], exchangeSquare: string | null = null): Intermezzo | null {
  const start = new Chess(fen);
  const first = parseUci(line[0] ?? "");
  if (!first) return null;
  const options = legalMoves(start).filter((option) => option.captured && option.to !== first.to && (option.to === exchangeSquare || exchangeResult(new Chess(fen), option) >= 1));
  if (!options.length) return null;
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of line.slice(0, MAX_LINE_PLIES)) {
    const move = playUci(chess, uci);
    if (!move) return null;
    moves.push(move);
  }
  for (let ply = 2; ply < moves.length; ply += 2) {
    const move = moves[ply];
    const option = options.find((candidate) => candidate.to === move.to && candidate.captured === move.captured);
    if (!move.captured || !option) continue;
    if (moves.slice(0, ply).some((earlier) => earlier.from === move.to || earlier.to === move.to)) return null;
    // Taking back where the opponent has just captured is the expected move: whatever comes first is an intermediate move.
    const retake = move.to === exchangeSquare;
    // The first move took the guard of that square: a removal of the defender, not a capture put off.
    if (!retake && moves[0].captured && start.attackers(move.to, moves[1]?.color ?? moves[0].color).includes(moves[0].to)) return null;
    // The piece that takes stood ready from the start: a pawn that walks up capturing on the way does not put anything off.
    if (moves.slice(0, ply).some((earlier) => earlier.to === move.from)) return null;
    const delayed = lineYield(fen, line, 0, ply + 2);
    // Taking at once is worth what it wins, less the best capture it leaves the opponent (often the very reason to wait).
    const now = new Chess(fen);
    now.move({ from: option.from, to: option.to, promotion: option.promotion });
    const answer = Math.max(0, ...legalMoves(now).filter((reply) => reply.captured).map((reply) => exchangeResult(new Chess(now.fen()), reply)));
    const atOnce = exchangeResult(new Chess(fen), option) - answer;
    // In a mating attack the capture on the way is not what the first move put off.
    if (delayed.mate || move.san.includes("#") || delayed.balance < atOnce + (retake ? 0 : 1)) return null;
    return { square: move.to, piece: move.captured, first: moves[0].captured ? "capture" : moves[0].san.includes("+") ? undefined : "move" };
  }
  return null;
}

/** Half-moves in which a motif is looked for: beyond the length of a Lichess puzzle, an engine line drifts away from the point of its first move. */
const MOTIF_PLIES = 7;

/** The part of an engine line where a motif counts: all of it when it mates. */
const motifLine = (fen: string, line: string[]): string[] => line.length <= MOTIF_PLIES || lineMate(fen, line) ? line : line.slice(0, MOTIF_PLIES);

function walkCombination(fen: string, whole: string[], exchangeSquare: string | null = null): { themes: Set<TacticThemeId>; attraction: Attraction | null; intermezzo: Intermezzo | null } {
  const line = motifLine(fen, whole);
  const short = whole.length <= MOTIF_PLIES;
  const themes = new Set<TacticThemeId>();
  let attraction: Attraction | null = null;
  let intermezzo: Intermezzo | null = null;
  let waiting: Intermezzo | null = null;
  try {
    const chess = new Chess(fen);
    let bait: Square | null = null;
    // The bait was an even trade rather than a sacrifice: it is an attraction only if what it lured is then struck with profit.
    let exchange = false;
    // The move that offered the bait, when it is not the first one of the line.
    let baitSan: string | undefined;
    // The bait already won material (the king took back less than it lost): only a blow that is itself a motif makes it an attraction.
    let won = false;
    // The opponent's last reply was forced: their only legal move, or an answer to a check (then only the piece that answered it counts).
    let forcedReply = false;
    let checkAnswer: Square | null = null;
    // Captures possible before a check: the same capture after the check is a blow of its own on a lured piece.
    let postponed: { captures: Map<Square, string> } | null = null;
    for (let ply = 0; ply < line.length && ply < COMBINATION_MOVES * 2; ply += 2) {
      const before = new Chess(chess.fen());
      const move = playUci(chess, line[ply]);
      if (!move) break;
      const found = moveThemes(before, chess, move, ply === 0);
      // A pin born on a later move depends on a reply the opponent was free not to play: it is not the motif of the move shown.
      if (ply > 0 && !forcedReply && !pinsCheckAnswer(before, chess, move, checkAnswer)) found.delete("pin");
      let putOff = false;
      if (postponed && move.captured && postponed.captures.get(move.to) === move.captured) {
        putOff = true;
        if (ply === 2) waiting ??= { square: move.to, piece: move.captured, unnamed: true };
      }
      // The captures possible before the move are only listed when it gives check (the light generator skips the notation of each move).
      postponed = chess.isCheck()
        ? { captures: new Map(legalMoves(before).filter((option) => option.captured && option.to !== move.to).map((option) => [option.to, option.captured!] as [Square, string])) }
        : null;
      // Attraction: the piece offered was taken, and the next move hits the one that took it. After a sacrifice, a blow that is itself
      // a motif is enough, and so is a check on the lured king that is itself a fork, a skewer, a discovery or a promotion; otherwise
      // (a mere check, or after an even trade) the blow must pay off.
      const lured = bait ? chess.get(bait)?.type : undefined;
      const kingStrike = lured === "k" && chess.isCheck() && [...found].some((theme) => KING_STRIKES.has(theme));
      // A sacrifice the king took, at once checked on the square it was drawn to: the engine line plays it for the attack that follows.
      const kingHunt = lured === "k" && chess.isCheck() && !exchange && !won;
      // A mate that only passes by a lured piece other than the king does not strike it: that piece was moved out of the way (a deflection).
      // Likewise a pawn or a minor piece that recaptures, or a rook or queen the line then leaves alone: it was led away, not led somewhere.
      const drawn = lured === "k" || ((lured === "q" || lured === "r") && !move.promotion && (found.has("skewer") || found.has("fork") || lineYield(fen, line, ply, ply + 5, bait!).taken));
      if (bait && lured && drawn && !(lured !== "k" && chess.isCheckmate()) && (chess.attackers(bait, move.color).includes(move.to) || (lured === "k" && chess.isCheck()))
        && (((found.size || putOff) && !exchange) || kingStrike || kingHunt || (!won && (!exchange || lured === "k") && blowPaysOff(fen, line, ply, bait, lured === "k" && chess.isCheck())))) {
        attraction ??= { square: bait, piece: lured, san: move.san, exchange, check: (kingHunt && !found.size && !kingStrike) || undefined, later: baitSan };
        found.add("attraction");
      }
      // A skewer that only lines up further on is told only when the line plays it out (`lineSkewer` below).
      // Likewise a back-rank mate that is only threatened: it counts for the first move, unless the reply takes the piece that threatens it.
      const idleThreat = !chess.isCheckmate() && (ply > 0 || takesBack(line));
      // A fork further on counts when it ends the line; before that, only when `lineFork` below sees it.
      const passing = ply > 0 && ply + 1 < line.length;
      // A line opened on a piece, or a pin, counts when the line bears it out (`lineDiscovery`, `heldPin` and `cashedPin` below); only a line too short to tell leaves the first impression.
      const opening = ply > 0 || line.length > 2;
      for (const theme of found) if (!(ply && theme === "skewer") && !(passing && theme === "fork") && !(opening && (theme === "discovered" || theme === "pin")) && !(idleThreat && theme === "back-rank")) themes.add(theme);
      if (chess.isGameOver() || !(chess.isCheck() || move.captured)) break;
      if (!line[ply + 1]) break;
      forcedReply = legalMoves(chess).length === 1;
      const answersCheck = chess.isCheck();
      const reply = playUci(chess, line[ply + 1]);
      if (!reply) break;
      checkAnswer = answersCheck ? reply.to : null;
      // The targeted piece has moved, or another has replaced it: it is no longer the same capture.
      postponed?.captures.delete(reply.from);
      postponed?.captures.delete(reply.to);
      const lost = PIECE_VALUES[move.piece] - (move.captured ? PIECE_VALUES[move.captured] : 0);
      bait = reply.to === move.to && (lost > 0 || reply.piece === "k") ? move.to : null;
      exchange = lost <= 0;
      won = lost < 0;
      baitSan = ply > 0 ? move.san : undefined;
    }
    const mate = finalMate(fen, line);
    if (mate) {
      for (const theme of mate) themes.add(theme);
    }
    if (!mate) {
      const delayed = waiting ? null : postponedCapture(fen, line, exchangeSquare);
      intermezzo = waiting ?? (delayed && { ...delayed, unnamed: true });
    }
    // In a mating attack, the capture on the way is not what the move put off.
    const slipped = mate ? null : lineIntermezzo(fen, line, exchangeSquare);
    // In an engine line, longer than a puzzle, a quiet move played later before a recapture is worth telling only if the line wins something.
    const idle = whole.length > MOTIF_PLIES && slipped && slipped.ply > 0 && !slipped.slipped.captured && !slipped.slipped.san.includes("+") && lineYield(fen, line, 0, line.length).balance < 1;
    if (slipped && !idle) {
      themes.add("intermezzo");
      const { san, captured } = slipped.slipped;
      intermezzo = { square: slipped.capture.to as Square, piece: slipped.capture.captured!, first: captured ? "capture" : san.includes("+") ? undefined : "move", later: slipped.ply ? san : undefined };
    }
    const deflection = lineDeflection(fen, line);
    if (deflection) themes.add(deflection.kind);
    else for (const kind of laterDeflections(fen, line)) themes.add(kind);
    if (guardLeft(fen, line)) themes.add("deflection");
    if (guardTaken(fen, line)) themes.add("removal");
    if (lineSkewer(fen, line)) themes.add("skewer");
    if (lineFork(fen, line)) themes.add("fork");
    if (lineDoubleCheck(fen, line)) themes.add("double-check");
    if (lineTrapped(fen, line, short)) themes.add("trapped");
    if (lineDiscovery(fen, line)) themes.add("discovered");
    if (heldPin(fen, line, short) || cashedPin(fen, line)) themes.add("pin");
    attraction ??= luredAndTaken(fen, line, short);
    if (attraction) themes.add("attraction");
  } catch {
    // Unreadable line: we keep what we have seen so far.
  }
  return { themes, attraction, intermezzo };
}

/** `exchangeSquare`: square where the move before the position has just captured (see solutionExplanation). */
export function solutionThemes(fen: string, bestUci: string, pv?: string[], exchangeSquare: string | null = null): TacticThemeId[] {
  if (!parseUci(bestUci)) return [];
  const line = pv?.[0] === bestUci ? pv : [bestUci];
  const themes = walkCombination(fen, line, exchangeSquare).themes;
  // The walk stops at the first quiet move: a pawn that queens later in the engine's line is still the point of the solution.
  if (line.slice(0, 8).some((uci, ply) => ply % 2 === 0 && uci.length === 5)) themes.add("promotion");
  return [...themes];
}

/** The best move is itself the fork, and the reply does not simply take the forking piece. */
export function forksAtOnce(fen: string, bestUci: string, pv?: string[]): boolean {
  const reply = pv?.[0] === bestUci ? pv[1] : undefined;
  if (reply?.slice(2, 4) === bestUci.slice(2, 4)) return false;
  return solutionThemes(fen, bestUci).includes("fork") || (reply !== undefined && lineFork(fen, [bestUci, reply]) !== null);
}

/** The opposing piece that `move` targets through one of its own: the attack only waits for this piece to move aside. */
export function maskedAim(after: Chess, move: Move): { text: string; uci: string; say: string } | null {
  if (after.isCheck() || (move.piece !== "r" && move.piece !== "b" && move.piece !== "q")) return null;
  const before = new Chess(move.before);
  for (const direction of SLIDER_DIRECTIONS[move.piece]) {
    const [mask, target] = piecesAlongRay(after, move.to, direction);
    if (!mask || !target || mask.color !== move.color || target.color === move.color) continue;
    if (mask.type === "p" || mask.type === "k" || PIECE_VALUES[target.type] <= PIECE_VALUES[move.piece]) continue;
    // Already on this line before the move: it changes nothing about the threat.
    if (piecesAlongRay(before, move.from, direction)[1]?.square === target.square) continue;
    if (!withTurn(after.fen(), move.color).moves({ square: mask.square }).length) continue;
    const hit = target.type === "k" ? L("c’est échec", "it is check") : L(feminine(target.type) ? "elle est attaquée" : "il est attaqué", "it is attacked");
    const say = L(`${theirs(target.type)} ${PIECE_NAMES[target.type]} derrière`, `${theirs(target.type)} ${PIECE_NAMES[target.type]} behind`);
    const own = PIECE_POSSESSIVES[mask.type];
    return { say, uci: `${move.to}${target.square}`, text: L(`vise ${say} ${own} ${PIECE_NAMES[mask.type]} ${mask.square} : dès ${feminine(mask.type) ? "qu’elle" : "qu’il"} bouge, ${hit}`, `aims at ${say} ${own} ${PIECE_NAMES[mask.type]} ${mask.square}: as soon as it moves, ${hit}`) };
  }
  return null;
}

/** Purpose of a quiet move, with no threat or gain, always verified on the position: parrying a check, developing, taking the centre, castling, occupying an open file, pushing a passed pawn, holding an outpost, doubling or connecting the rooks, protecting, hampering an opposing piece, freeing a piece, giving the king air, supporting a pawn, activating the king, improving a piece. Written without a possessive, it holds for both sides. */
function quietPurpose(after: Chess, move: Move): string | null {
  if (move.captured) return null;
  const before = new Chess(move.before);
  if (before.isCheck()) return L("pare l'échec", "parries the check");
  if (move.san.startsWith("O-O")) return L("met le roi à l'abri et active la tour", "puts the king to safety and activates the rook");
  const homeRank = move.color === "w" ? "1" : "8";
  const pawnRank = move.color === "w" ? "3" : "6";
  const ownAt = (square: string, type: string) => { const piece = after.get(square as Square); return piece?.color === move.color && piece.type === type; };
  // Fianchettoed bishop: on b2/g2 (b7/g7), behind its pawn advanced one square; the pawn that announces it prepares it.
  if (move.piece === "b" && ["b", "g"].includes(move.to[0]) && move.to[1] === (move.color === "w" ? "2" : "7") && ownAt(`${move.to[0]}${pawnRank}`, "p")) return L("place le fou en fianchetto sur la grande diagonale", "places the bishop on the long diagonal in a fianchetto");
  if (move.piece === "p" && ["b", "g"].includes(move.to[0]) && move.to[1] === pawnRank && move.from[0] === move.to[0] && ownAt(`${move.to[0] === "g" ? "f" : "c"}${homeRank}`, "b")) return L("prépare le fianchetto du fou", "prepares the bishop's fianchetto");
  if ((move.piece === "n" || move.piece === "b") && move.from[1] === homeRank) return L(`développe le ${PIECE_NAMES[move.piece]}`, `develops the ${PIECE_NAMES[move.piece]}`);
  if (move.piece === "p" && ["d4", "e4", "d5", "e5"].includes(move.to)) return L("occupe le centre", "occupies the centre");
  const aim = maskedAim(after, move);
  if (aim) return aim.text;
  const openFile = [..."12345678"].every((rank) => after.get(`${move.to[0]}${rank}` as Square)?.type !== "p");
  if (move.piece === "r" && move.from[0] !== move.to[0] && openFile) return L("prend la colonne ouverte", "takes the open file");
  if (move.promotion || after.isCheck()) return null;
  if (move.piece === "p" && passedPawns(after.fen(), move.color).includes(move.to)) return passedPawnPush(move);
  const foe = move.color === "w" ? "b" : "w";
  const own = (square: string, type: string) => { const piece = after.get(square as Square); return piece?.color === move.color && piece.type === type; };
  const covered = after.attackers(move.to, move.color);
  if (move.piece === "n" && (move.color === "w" ? "56" : "43").includes(move.to[1]) && covered.some((square) => own(square, "p")) && !pawnCanChase(after, move.to, foe)) return L("installe le cavalier, qu'aucun pion ne peut chasser", "settles the knight where no pawn can chase it away");
  if (move.piece === "r") {
    const seventh = move.color === "w" ? "7" : "2";
    const last = move.color === "w" ? "8" : "1";
    const onRank = (rank: string, type: string) => [...FILES].filter((file) => { const piece = after.get(`${file}${rank}` as Square); return piece?.color === foe && piece.type === type; }).length;
    if (move.to[1] === seventh && move.from[1] !== seventh && !after.attackers(move.to, foe).length && (onRank(last, "k") || onRank(seventh, "p") >= 2)) return L("installe la tour sur la septième rangée", "places the rook on the seventh rank");
    if (move.from[0] !== move.to[0] && covered.some((square) => square[0] === move.to[0] && own(square, "r"))) return L("double les tours", "doubles the rooks");
  }
  const byValue = (x: { type: keyof typeof PIECE_NAMES }, y: { type: keyof typeof PIECE_NAMES }) => PIECE_VALUES[y.type] - PIECE_VALUES[x.type];
  const pieces = (color: "w" | "b") => SQUARES.flatMap((square) => {
    const piece = after.get(square);
    return piece?.color === color && piece.type !== "k" ? [{ type: piece.type, square }] : [];
  });
  const guarded = pieces(move.color).filter(({ square }) => square !== move.to && after.attackers(square, foe).length > 0 && after.attackers(square, move.color).includes(move.to) && !before.attackers(square, move.color).includes(move.from)).sort(byValue)[0];
  if (guarded) return L(`protège ${definite(guarded.type)} ${PIECE_NAMES[guarded.type]} ${guarded.square}`, `protects the ${PIECE_NAMES[guarded.type]} on ${guarded.square}`);
  const foeBefore = withTurn(move.before, foe);
  const hindered = pieces(foe).filter(({ type }) => type !== "p").map((piece) => ({ ...piece, lost: foeBefore.moves({ square: piece.square }).length - after.moves({ square: piece.square }).length })).filter(({ lost }) => lost >= MOBILITY_STEP).sort((x, y) => y.lost - x.lost || byValue(x, y))[0];
  if (hindered) return L(`prive ${definite(hindered.type)} ${PIECE_NAMES[hindered.type]} adverse ${hindered.square} de ${hindered.lost} cases`, `takes ${hindered.lost} squares away from the enemy ${PIECE_NAMES[hindered.type]} on ${hindered.square}`);
  const rooks = pieces(move.color).filter(({ type }) => type === "r").map(({ square }) => square);
  const home = move.color === "w" ? "1" : "8";
  if (move.piece !== "r" && rooks.length === 2 && rooks.every((square) => square[1] === home) && after.attackers(rooks[0], move.color).includes(rooks[1]) && !before.attackers(rooks[0], move.color).includes(rooks[1])) return L("relie les tours", "connects the rooks");
  const mine = withTurn(after.fen(), move.color);
  if (move.piece === "p") {
    const king = SQUARES.find((square) => own(square, "k"))!;
    const heavy = pieces(foe).some(({ type }) => type === "r" || type === "q");
    const beside = !"de".includes(king[0]) && Math.abs(FILES.indexOf(move.from[0]) - FILES.indexOf(king[0])) <= 1;
    const escapes = (chess: Chess) => chess.moves({ square: king, verbose: true }).some(({ to }) => to[1] !== home);
    if (heavy && beside && king[1] === home && !escapes(before) && escapes(mine)) return L("donne de l'air au roi", "gives the king some air");
    // Pawn break: the pawn comes into contact with an opposing pawn chain (the targeted pawn protects a pawn or is protected by one).
    const diagonals = (square: string, rankStep: number) => [-1, 1].map((side) => FILES[FILES.indexOf(square[0]) + side]).filter(Boolean).map((file) => `${file}${Number(square[1]) + rankStep}` as Square);
    const foePawn = (square: Square) => after.get(square)?.type === "p" && after.get(square)?.color === foe;
    const forward = move.color === "w" ? 1 : -1;
    const contact = diagonals(move.to, forward).find((square) => foePawn(square) && [...diagonals(square, forward), ...diagonals(square, -forward)].some(foePawn));
    if (contact) return L(`coup de rupture contre le pion ${contact}`, `pawn break against the pawn on ${contact}`);
    const freed = pieces(move.color).filter(({ type, square }) => (type === "b" || type === "q") && square !== move.to).map((piece) => ({ ...piece, gained: mine.moves({ square: piece.square }).length - before.moves({ square: piece.square }).length })).filter(({ gained }) => gained >= MOBILITY_STEP).sort((x, y) => y.gained - x.gained)[0];
    if (freed) return L(`libère ${definite(freed.type)} ${PIECE_NAMES[freed.type]} ${freed.square}`, `frees the ${PIECE_NAMES[freed.type]} on ${freed.square}`);
    const ahead = String(Number(move.to[1]) + (move.color === "w" ? 1 : -1));
    const held = [-1, 1].map((side) => `${FILES[FILES.indexOf(move.to[0]) + side]}${ahead}`).find((square) => own(square, "p") && (move.color === "w" ? square[1] >= "4" : square[1] <= "5") && !before.attackers(square as Square, move.color).some((from) => before.get(from)?.type === "p"));
    if (held) return L(`soutient le pion ${held}`, `supports the pawn on ${held}`);
    const attacked = [-1, 1].map((side) => FILES[FILES.indexOf(move.to[0]) + side]).filter(Boolean).map((file) => `${file}${Number(move.to[1]) + forward}`);
    const central = attacked.find((square) => ["d4", "e4", "d5", "e5"].includes(square));
    return central ? L(`contrôle la case centrale ${central}`, `controls the central square ${central}`) : null;
  }
  if (move.piece === "k") {
    const fromCentre = (square: string) => Math.max(Math.abs(FILES.indexOf(square[0]) - 3.5), Math.abs(Number(square[1]) - 4.5));
    // In the endgame only: with pieces on the board, a king that advances exposes itself.
    const errand = kingErrand(move);
    if (errand) return errand;
    const endgame = [...pieces("w"), ...pieces("b")].filter(({ type }) => type !== "p").length <= ENDGAME_PIECES;
    const queens = SQUARES.some((square) => after.get(square)?.type === "q");
    return endgame && !queens && fromCentre(move.to) < fromCentre(move.from) ? L("active le roi", "activates the king") : null;
  }
  const gained = withTurn(after.fen(), move.color).moves({ square: move.to }).length - before.moves({ square: move.from }).length;
  if (gained >= MOBILITY_STEP) return L(`améliore ${definite(move.piece)} ${PIECE_NAMES[move.piece]}, qui gagne ${gained} cases`, `improves the ${PIECE_NAMES[move.piece]}, which gains ${gained} squares`);
  // Last resort, facts rather than silence: the piece this move has just defended (nothing guarded it before), otherwise a fallback.
  const unprotected = pieces(move.color).filter(({ square }) => square !== move.to && after.attackers(square, move.color).includes(move.to) && before.attackers(square, move.color).length === 0).sort(byValue)[0];
  if (unprotected) return L(`protège ${definite(unprotected.type)} ${PIECE_NAMES[unprotected.type]} ${unprotected.square}, que rien ne défendait`, `protects the ${PIECE_NAMES[unprotected.type]} on ${unprotected.square}, which nothing defended`);
  const rankStep = Number(move.to[1]) - Number(move.from[1]);
  return (move.color === "w" ? rankStep < 0 : rankStep > 0) ?L(`recule ${definite(move.piece)} ${PIECE_NAMES[move.piece]}`, `pulls the ${PIECE_NAMES[move.piece]} back`) : null;
}

/** Number of squares gained or removed from which a piece's mobility deserves to be cited. */
const MOBILITY_STEP = 3;


