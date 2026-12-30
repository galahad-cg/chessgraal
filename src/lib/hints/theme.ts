/** Theme and hints of a best move. */
import { Chess } from "chess.js";
import { deflectionTheme, lineDeflection } from "../deflection";
import { inFrench, L, parseUci, PIECE_ARTICLES, PIECE_NAMES, PIECE_POSSESSIVES, pickAs } from "./core";
import { describeThreatFindings, rankFindings } from "./rejected";

type ThemeCode = "fork" | "pin" | "skewer" | "discovered" | "double" | "pinned-target" | "threat" | "threat-loose";

const THEME_TEXTS: Record<ThemeCode, [string, string]> = {
  fork: ["une fourchette", "a fork"],
  pin: ["un clouage", "a pin"],
  skewer: ["une enfilade", "a skewer"],
  discovered: ["un échec à la découverte", "a discovered check"],
  double: ["un double échec", "a double check"],
  "pinned-target": ["une pièce clouée à attaquer", "a pinned piece to attack"],
  "threat-loose": ["une menace sur une pièce adverse", "a threat to an enemy piece"],
  threat: ["", ""],
};

/** The theme, with a language-independent code (the findings of `rankFindings` are written in the active language). */
function themeOf(fen: string, bestUci: string, pv?: string[]): { code: ThemeCode | "deflection"; text: string; top?: string } | null {
  const parts = parseUci(bestUci);
  if (!parts) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move(parts);
    if (!move || chess.isCheckmate()) return null;
    const deflection = lineDeflection(fen, pv?.[0] === bestUci ? pv : [bestUci]);
    if (deflection) return { code: "deflection", text: deflectionTheme(deflection.kind) };
    const top = rankFindings(describeThreatFindings(chess, move.to, move.color)).find((item) => item.weight >= 3)?.text;
    if (!top) return null;
    const known = (code: ThemeCode) => ({ code, text: L(THEME_TEXTS[code][0], THEME_TEXTS[code][1]), top });
    if (/^(fourchette|fork)/.test(top)) return known("fork");
    if (/ (est cloué|is pinned)/.test(top)) return known("pin");
    if (/s’écarter|move away/.test(top)) return known("skewer");
    if (/^(échec à la découverte|discovered check)/.test(top)) return known("discovered");
    if (/^(double échec|double check)/.test(top)) return known("double");
    if (/^(menace|threatens) .+, (cloué|pinned)/.test(top)) return known("pinned-target");
    const target = /^(?:menace \S+|threatens your) (pion|cavalier|fou|tour|dame|pawn|knight|bishop|rook|queen) /.exec(top)?.[1];
    if (target) {
      const text = inFrench() ? `une menace sur ${target === "tour" || target === "dame" ? "une" : "un"} ${target} adverse` : `a threat to an enemy ${target}`;
      return { code: "threat", text, top };
    }
    if (/^(menace|threatens)/.test(top)) return known("threat-loose");
    return null;
  } catch {
    return null;
  }
}

/** Tactical theme of the best move (fork, pin…), without square or piece: enough to steer the search without giving the solution; null if nothing clear. */
export function bestMoveTheme(fen: string, bestUci: string, pv?: string[]): string | null {
  return themeOf(fen, bestUci, pv)?.text ?? null;
}

/** These sentences are written from the victim's point of view (“ton fou”, “your bishop”): here the victim is the opponent. */
export const aboutOpponent = (text: string) => text.replace(/\bton /g, "son ").replace(/\bta /g, "sa ").replace(/\byour /g, "their ");

/** After a refused attempt: the missed theme and what it targeted, never the move nor the piece that plays it, which remain to be found. */
export function missedThemeText(fen: string, bestUci: string, pv?: string[]): string | null {
  const found = themeOf(fen, bestUci, pv);
  if (!found) return null;
  const { code, text: theme } = found;
  const top = found.top ?? "";
  const skewer = inFrench()
    ? /^(.+) doit (?:prendre ou )?s’écarter et laisser (.+) attaquée?(?: \(enfilade\))?$/.exec(top)
    : /^(.+) must (?:capture or )?move away and leave (.+) attacked(?: \(skewer\))?$/.exec(top);
  const fork = inFrench() ? / qui attaque (.+)$/.exec(top) : /, attacking (.+)$/.exec(top);
  const pinned = inFrench() ? /^(.+?) est cloué/.exec(top) : /^(.+?) is pinned/.exec(top);
  const aim =
    code === "fork" && fork ? L(`sur ${fork[1]}`, `on ${fork[1]}`)
    : code === "pin" && pinned ? L(`de ${pinned[1]}`, `of ${pinned[1]}`)
    : code === "skewer" && skewer ? L(`sur ${skewer[1]} et ${skewer[2]}`, `on ${skewer[1]} and ${skewer[2]}`)
    : null;
  // The king does not need its square: we know where it is.
  return aim ? L(`Tu rates ${theme} ${aboutOpponent(aim).replace(/roi [a-h][1-8]/, "roi")}.`, `You are missing ${theme} ${aboutOpponent(aim).replace(/king [a-h][1-8]/, "king")}.`) : L(`Tu rates ${theme}.`, `You are missing ${theme}.`);
}

/** Hint 2, the motif: nature of the best move (mate, check, capture, promotion, castling or quiet move), completed by the tactical theme if there is one. */
export function motifHint(fen: string, bestUci: string, pv?: string[]): string | null {
  const base = motifNature(fen, bestUci);
  if (!base) return base;
  const theme = bestMoveTheme(fen, bestUci, pv);
  if (!theme) return base;
  // A theme that already names the check (“un échec à la découverte”) replaces “Ton meilleur coup donne échec.”: only the capture is kept.
  const checkTheme = /échec|check/i.test(theme) && /échec|check/i.test(base);
  const lead = checkTheme ? (/prise|prends|capture/i.test(base) ? `${L("Il y a une prise à faire.", "There is a capture to make.")} ` : "") : `${base} `;
  return `${lead}${L("Thème à chercher : ", "Theme to look for: ")}${theme}.`;
}

function motifNature(fen: string, bestUci: string): string | null {
  const parts = parseUci(bestUci);
  if (!parts) return null;
  const chess = new Chess(fen);
  let move;
  try {
    move = chess.move(parts);
  } catch {
    return null;
  }
  if (!move) return null;
  if (!inFrench()) {
    if (chess.isCheckmate()) return pickAs("hint-mate", "There is a mate. Find it.", "One move is enough to finish. Which one?", "The game can end right here. It is up to you to see how.");
    if (chess.isCheck()) return move.flags.includes("c") || move.flags.includes("e") ? pickAs("hint-capture-check", "Capture, and give check at the same time.", "A capture with check: that is the lead.") : pickAs("hint-check", "Your best move gives check.", "Look among the checks.");
    if (move.flags.includes("c") || move.flags.includes("e")) return pickAs("hint-capture", "There is something to capture. What?", "A capture deserves your attention here.", "Look at what you can capture.");
    if (move.flags.includes("p") || move.promotion) return pickAs("hint-promotion", "A pawn is about to arrive: think of promotion.", "A pawn can transform: think of promotion.");
    if (move.flags.includes("k") || move.flags.includes("q")) return pickAs("hint-castle", "Your king would be better elsewhere: think of castling.", "Tuck your king away: castling is possible.");
    return pickAs("hint-quiet", "No capture or check here: look for a quiet move.", "No capture or check: improve a piece or defend yourself.", "A quiet move is called for: strengthen your position or prepare what follows.");
  }
  if (chess.isCheckmate()) return pickAs("hint-mate", "Il y a un mat. Trouve-le.", "Un seul coup suffit à finir. Lequel ?", "Cette partie peut s’arrêter ici. À toi de voir comment.");
  if (chess.isCheck()) return move.flags.includes("c") || move.flags.includes("e") ? pickAs("hint-capture-check", "Prends, et donne échec du même coup.", "Une prise avec échec : voilà la piste.") : pickAs("hint-check", "Ton meilleur coup donne échec.", "Cherche du côté des échecs.");
  if (move.flags.includes("c") || move.flags.includes("e")) return pickAs("hint-capture", "Il y a quelque chose à prendre. Quoi ?", "Une prise mérite ton attention ici.", "Regarde ce que tu peux prendre.");
  if (move.flags.includes("p") || move.promotion) return pickAs("hint-promotion", "Un pion touche au but : pense à la promotion.", "Un pion peut se transformer : pense à la promotion.");
  if (move.flags.includes("k") || move.flags.includes("q")) return pickAs("hint-castle", "Ton roi serait mieux ailleurs : pense au roque.", "Mets ton roi à l’abri : le roque est possible.");
  return pickAs("hint-quiet", "Pas de prise ni d’échec ici : cherche un coup calme.", "Pas de prise ni d’échec : améliore une pièce ou défends-toi.", "Un coup calme est attendu : renforce ta position ou prépare la suite.");
}

/** Hint 3, the piece to play: its type and square, without revealing the destination (the solution stays behind its button). */
export function pieceHint(fen: string, bestUci: string): string | null {
  const parts = parseUci(bestUci);
  if (!parts) return null;
  try {
    const piece = new Chess(fen).get(parts.from);
    if (!piece) return null;
    const name = `${PIECE_NAMES[piece.type]} ${parts.from}`;
    const steps = (Number(parts.to[1]) - Number(parts.from[1])) * (piece.color === "w" ? 1 : -1);
    const pronoun = L(PIECE_ARTICLES[piece.type] === "une" ? "Elle" : "Il", "It");
    const direction = steps > 0 ? L(`${pronoun} peut avancer vers le camp adverse.`, `${pronoun} can advance towards the opponent's side.`) : steps < 0 ? L(`${pronoun} peut reculer.`, `${pronoun} can move back.`) : L(`${pronoun} peut se déplacer latéralement.`, `${pronoun} can move sideways.`);
    const possessive = PIECE_POSSESSIVES[piece.type];
    const intro = inFrench() ? pickAs("hint-piece", `Regarde ${possessive} ${name}.`, `Pense à bouger ${possessive} ${name}.`, `C’est ${possessive} ${name} qu’il faut jouer.`) : pickAs("hint-piece", `Look at ${possessive} ${name}.`, `Think about moving ${possessive} ${name}.`, `It is ${possessive} ${name} that needs to be played.`);
    return `${intro} ${direction}`;

  } catch {
    return null;
  }
}

/** Line: beginning of the engine line in algebraic notation (stops at the first illegal move). */
export function variationHint(fen: string, pv: string[], maxPlies = 4): string | null {
  const chess = new Chess(fen);
  const parts: string[] = [];
  for (const uci of pv.slice(0, maxPlies)) {
    const coords = parseUci(uci);
    if (!coords) break;
    const white = chess.turn() === "w";
    const moveNumber = Number(chess.fen().split(" ")[5]); // move number before playing
    let move;
    try {
      move = chess.move(coords);
    } catch {
      break;
    }
    if (!move) break;
    parts.push(white ? `${moveNumber}. ${move.san}` : parts.length === 0 ? `${moveNumber}… ${move.san}` : move.san);
  }
  return parts.length ? parts.join(" ") : null;
}
