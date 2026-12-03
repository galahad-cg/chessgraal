import { Chess, type Color, type Square } from "chess.js";
import { L, pick } from "./hints/core";
import { squareRule, takesOpposition } from "./pawnEndings";
import { lucenaBridge, philidorDefence } from "./rookEndings";
import { freesBishop, opensForBishop } from "./minorEndings";

/**
 * Galahad's « advice » layer: at the end of some bubbles, a single established principle (develop, castle, centre,
 * open file, active king in the endgame, passed pawn), tied to the move just played. Nothing new is analysed:
 * we only recognise an ordinary move that illustrates the principle, never an engine figure.
 */
export type AdviceId = "castled" | "develop" | "center" | "castle-soon" | "open-file" | "doubled-rooks" | "seventh-rank" | "outpost" | "rim-knight" | "king-active" | "passed-pawn" | "opposition" | "square-rule" | "lucena" | "philidor" | "bad-bishop" | "bishop-open";

const HOMES: Record<Color, { square: Square; type: "n" | "b" }[]> = {
  w: [{ square: "b1", type: "n" }, { square: "g1", type: "n" }, { square: "c1", type: "b" }, { square: "f1", type: "b" }],
  b: [{ square: "b8", type: "n" }, { square: "g8", type: "n" }, { square: "c8", type: "b" }, { square: "f8", type: "b" }],
};

/** One piece of advice per three eligible moves, so that it stays advice and not a refrain. */
const ADVICE_RATE = 3;
/** A principle is not repeated until other pieces of advice (that many) have been given in the meantime. */
const ADVICE_GAP = 3;
const ADVICE_CACHE_LIMIT = 400;

const settled = new Map<string, string | null>();
let recent: AdviceId[] = [];

/** Forgets the advice already given (for the tests). */
export const resetAdvice = () => { settled.clear(); recent = []; };

const hash = (text: string) => [...text].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);

const TEXTS: Record<AdviceId, () => string[]> = {
  castled: () => [
    L("Roi à l’abri : pense maintenant à relier tes tours en sortant les pièces qui restent.", "King safe: now connect your rooks by developing the remaining pieces."),
    L("Le roque est fait : c’est le moment de mettre les tours en jeu.", "Castling is done: now is the time to bring the rooks into play."),
  ],
  develop: () => [
    L("Sortir cavaliers et fous avant de lancer l’attaque : chaque pièce développée compte.", "Develop knights and bishops before attacking: every developed piece counts."),
    L("Conseil : développe toutes tes pièces mineures avant de bouger deux fois la même.", "Tip: develop all your minor pieces before moving the same one twice."),
    L("En ouverture, mieux vaut une nouvelle pièce en jeu qu’un deuxième coup de la même pièce.", "In the opening, a new piece in play beats a second move with the same one."),
  ],
  center: () => [
    L("Le centre est la clé : un pion en e4 ou en d4 donne de la place à tes pièces.", "The centre is the key: a pawn on e4 or d4 gives your pieces room."),
    L("Occuper le centre avec un pion libère tes pièces et gêne celles de l’adversaire.", "A pawn in the centre frees your pieces and cramps your opponent’s."),
  ],
  "castle-soon": () => [
    L("Pense à roquer bientôt : ton roi sera plus à l’abri et ta tour entrera en jeu.", "Think about castling soon: your king will be safer and your rook will join the game."),
    L("Ton roi attend encore au centre : le roque est un bon réflexe avant d’attaquer.", "Your king is still in the centre: castling is a good habit before attacking."),
  ],
  "open-file": () => [
    L("Les tours aiment les colonnes ouvertes : c’est là qu’elles pèsent le plus.", "Rooks love open files: that is where they weigh the most."),
    L("Une tour sur une colonne ouverte menace d’entrer chez l’adversaire.", "A rook on an open file threatens to invade."),
  ],
  "doubled-rooks": () => [
    L("Deux tours sur la même colonne se soutiennent et frappent ensemble.", "Two rooks on the same file support each other and strike together."),
    L("Doubler les tours sur une colonne libre les fait peser sur la même cible.", "Doubling rooks on a free file makes them bear down on the same target."),
  ],
  "seventh-rank": () => [
    L("Une tour sur la 7e rangée attaque les pions restés chez eux et cantonne le roi adverse à sa dernière rangée.", "A rook on the seventh rank attacks the pawns still at home and keeps the enemy king on its back rank."),
    L("La 7e rangée est un poste en or : la tour y vise les pions et gêne le roi adverse.", "The seventh rank is a prime post: the rook eyes the pawns there and cramps the enemy king."),
  ],
  outpost: () => [
    L("Un cavalier soutenu par un pion, que nul pion adverse ne chasse, est très solide : un avant-poste.", "A knight backed by a pawn, which no enemy pawn can chase away, is very solid: an outpost."),
    L("Avant-poste : un cavalier avancé, soutenu par un pion, gêne l’adversaire sans qu’un pion puisse le déloger.", "Outpost: an advanced knight, backed by a pawn, cramps the opponent and no pawn can dislodge it."),
  ],
  "rim-knight": () => [
    L("Un cavalier au bord ne contrôle que 2 à 4 cases ; vers le centre, il peut en contrôler jusqu’à 8.", "A knight on the rim controls only 2 to 4 squares; towards the centre it can control up to 8."),
    L("Un cavalier au bord voit peu de cases : le ramener vers le centre l’active.", "A knight on the rim sees few squares: bringing it towards the centre activates it."),
  ],
  "king-active": () => [
    L("En finale, le roi devient une pièce active : rapproche-le du centre quand il ne risque rien.", "In the endgame the king becomes an active piece: bring it towards the centre when it is safe."),
    L("Quand il reste peu de pièces, ton roi peut s’avancer : vérifie d’abord qu’il ne risque aucun échec.", "With few pieces left, your king can step forward: first check that it faces no check."),
  ],
  "passed-pawn": () => [
    L("Un pion passé pèse lourd en finale : avance-le quand il est soutenu.", "A passed pawn weighs a lot in the endgame: advance it when it is supported."),
    L("Un pion passé est un atout : soutiens-le avec ton roi, puis pousse-le.", "A passed pawn is an asset: support it with your king, then push it."),
  ],
  opposition: () => [
    L("Prendre l’opposition : les rois face à face, une case entre eux, c’est à l’autre de céder le passage.", "Take the opposition: kings facing each other with one square between, the other side must give way."),
    L("Avec l’opposition, c’est ton adversaire qui doit écarter son roi et te laisser avancer.", "With the opposition, your opponent must step their king aside and let you advance."),
  ],
  "square-rule": () => [
    L("Règle du carré : un roi seul ne rattrape un pion passé que s’il est dans son carré, jusqu’à la promotion.", "Square rule: a lone king catches a passed pawn only if it stands inside the pawn’s square, up to promotion."),
    L("Pour savoir si un roi rattrape un pion passé, dessine le carré qui va du pion à sa case de promotion.", "To know if a king catches a passed pawn, draw the square from the pawn to its promotion square."),
  ],
  lucena: () => [
    L("Position de Lucena : roi devant son pion en 7e rangée, la tour sur la 4e rangée lui fait un pont contre les échecs.", "Lucena position: king in front of its pawn on the seventh rank, a rook on the fourth rank bridges it against checks."),
    L("Dans la position de Lucena, on gagne en construisant un pont : la tour en 4e rangée abrite le roi des échecs.", "In the Lucena position you win by building a bridge: the rook on the fourth rank shelters the king from checks."),
  ],
  philidor: () => [
    L("Position de Philidor : ta tour sur ta 3e rangée coupe le roi adverse, ton roi attend devant le pion.", "Philidor position: your rook on your third rank cuts off the enemy king while your king waits in front of the pawn."),
    L("La tour sur la 3e rangée interdit au roi adverse d’avancer : c’est la défense de Philidor, qui tient la nulle.", "A rook on the third rank stops the enemy king advancing: that is the Philidor defence, which holds the draw."),
  ],
  "bad-bishop": () => [
    L("Un fou gêné par ses propres pions sur sa couleur est un mauvais fou : place tes pions sur l’autre couleur.", "A bishop hemmed in by its own pawns on its colour is a bad bishop: put your pawns on the other colour."),
    L("Tes pions sur la couleur de ton fou le gênent : en pousser un d’une case le fait changer de couleur.", "Your pawns on your bishop’s colour hem it in: pushing one a single square moves it to the other colour."),
  ],
  "bishop-open": () => [
    L("Fou contre cavalier : avec des pions des deux côtés, ouvre le jeu, le fou y est plus fort.", "Bishop against knight: with pawns on both wings, open the position, the bishop is stronger there."),
    L("Un fou voit loin quand le jeu est ouvert : échanger des pions l’avantage face à un cavalier.", "A bishop sees far when the position is open: exchanging pawns favours it against a knight."),
  ],
};

/** All the wordings of a principle, in the active language (for the tests). */
export const adviceTexts = (id: AdviceId): string[] => TEXTS[id]();

const centreDistance =(square: Square) => {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
};

/** Squares a knight attacks from this square on an empty board (2 in a corner, 8 in the centre). */
const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const knightReach = (square: Square) => {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return KNIGHT_STEPS.filter(([df, dr]) => file + df >= 0 && file + df < 8 && rank + dr >= 0 && rank + dr < 8).length;
};

/** Principles this move illustrates, from the most telling to the least. */
export function illustratedPrinciples(fen: string, uci: string): AdviceId[] {
  try {
    const chess = new Chess(fen);
    const color = chess.turn();
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const piece = chess.get(from);
    if (!piece || piece.color !== color) return [];
    const fullmove = Number(fen.split(" ")[5]) || 1;
    const board = chess.board().flat().filter((square): square is NonNullable<typeof square> => Boolean(square));
    const queens = board.filter(({ type }) => type === "q").length;
    const pieces = board.filter(({ type }) => type !== "p" && type !== "k").length;
    const endgame = queens === 0 && pieces <= 6;
    const opening = fullmove <= 12 && !endgame;
    const found: AdviceId[] = [];
    const castling = piece.type === "k" && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2;
    const capture = Boolean(chess.get(to)) || (piece.type === "p" && from[0] !== to[0]);
    const move = chess.move({ from, to, promotion: uci[4] });
    if (!move) return [];
    if (opening && castling) found.push("castled");
    if (opening && (piece.type === "n" || piece.type === "b") && HOMES[color].some((home) => home.square === from && home.type === piece.type) && !capture) found.push("develop");
    if (opening && piece.type === "p" && !capture && ["e4", "d4", "e5", "d5"].includes(to)) found.push("center");
    const kingHome = color === "w" ? "e1" : "e8";
    const undeveloped = HOMES[color].filter(({ square, type }) => chess.get(square)?.type === type && chess.get(square)?.color === color).length;
    if (opening && !castling && fullmove >= 5 && 4 - undeveloped >= 2 && chess.get(kingHome)?.type === "k" && piece.type !== "k") found.push("castle-soon");
    // Middlegame plans: quiet moves whose purpose reads from the position after the move.
    const relativeRank = (square: Square) => (color === "w" ? Number(square[1]) : 9 - Number(square[1]));
    const after = chess.board().flat().filter((square): square is NonNullable<typeof square> => Boolean(square));
    const own = (type: string) => after.filter((square) => square.type === type && square.color === color);
    const enemyPawns = after.filter((square) => square.type === "p" && square.color !== color);
    if (piece.type === "r" && from[0] !== to[0] && !capture) {
      const ownPawnOnFile = own("p").some((pawn) => pawn.square[0] === to[0]);
      if (!ownPawnOnFile && own("r").some((rook) => rook.square !== to && rook.square[0] === to[0])) found.push("doubled-rooks");
    }
    if (piece.type === "r" && !capture && relativeRank(to) === 7 && relativeRank(from) !== 7) {
      const enemyKing = after.find((square) => square.type === "k" && square.color !== color);
      if (enemyKing && relativeRank(enemyKing.square) === 8 && enemyPawns.some((pawn) => relativeRank(pawn.square) === 7)) found.push("seventh-rank");
    }
    if (!endgame && piece.type === "n" && !capture && relativeRank(to) >= 4 && relativeRank(to) <= 6) {
      const behind = String(Number(to[1]) - (color === "w" ? 1 : -1));
      const supported = [-1, 1].some((step) => {
        const side = String.fromCharCode(to.charCodeAt(0) + step);
        const guard = chess.get(`${side}${behind}` as Square);
        return guard?.type === "p" && guard.color === color;
      });
      const chased = enemyPawns.some((pawn) => Math.abs(pawn.square.charCodeAt(0) - to.charCodeAt(0)) === 1 && relativeRank(pawn.square) > relativeRank(to));
      if (supported && !chased) found.push("outpost");
    }
    if (!opening && !endgame && piece.type === "n" && !capture && knightReach(from) <= 4 && knightReach(to) >= 6) found.push("rim-knight");
    if (!endgame && piece.type === "r" && from[0] !== to[0] && !capture) {
      const pawnsOnFile = chess.board().flat().some((square) => square?.type === "p" && square.square[0] === to[0]);
      if (!pawnsOnFile) found.push("open-file");
    }
    // King and pawn endgames: more precise landmarks than « the king becomes active » or « push the passed pawn », hence first.
    if (endgame && takesOpposition(fen, uci)) found.push("opposition");
    if (endgame && squareRule(fen, uci)) found.push("square-rule");
    if (endgame && lucenaBridge(fen, uci)) found.push("lucena");
    if (endgame && philidorDefence(fen, uci)) found.push("philidor");
    if (endgame && freesBishop(fen, uci)) found.push("bad-bishop");
    if (endgame && opensForBishop(fen, uci)) found.push("bishop-open");
    if (endgame && piece.type === "k" && centreDistance(to) < centreDistance(from)) found.push("king-active");
    if (endgame && piece.type === "p" && !capture) {
      const direction = color === "w" ? 1 : -1;
      const toFile = to.charCodeAt(0) - 97;
      const toRank = Number(to[1]);
      const blocked = chess.board().flat().some((square) => square?.type === "p" && square.color !== color && Math.abs(square.square.charCodeAt(0) - 97 - toFile) <= 1 && (Number(square.square[1]) - toRank) * direction > 0);
      if (!blocked) found.push("passed-pawn");
    }
    return found;
  } catch {
    return [];
  }
}

/**
 * The advice that goes with this move (position before the move + move), or null. Same move = same advice at each reread;
 * from one bubble to the next, a principle already said recently gives way to another or to nothing.
 */
export function adviceFor(fen: string, uci: string): string | null {
  const key = `${L("fr", "en")}|${fen}|${uci}`;
  if (settled.has(key)) return settled.get(key) ?? null;
  const candidates = illustratedPrinciples(fen, uci);
  let text: string | null = null;
  if (candidates.length && hash(`${fen}${uci}`) % ADVICE_RATE === 0) {
    const id = candidates.find((candidate) => !recent.includes(candidate));
    if (id) {
      text = pick(`advice-${id}`, TEXTS[id](), `${fen}${uci}`);
      recent = [...recent, id].slice(-ADVICE_GAP);
    }
  }
  if (settled.size >= ADVICE_CACHE_LIMIT) settled.clear();
  settled.set(key, text);
  return text;
}
