/** The general idea of the major openings, told by Galahad when learning. The other families have only their name, the expected move and the engine's evaluation. */
import { Chess } from "chess.js";
import { L, materialOf } from "./hints/core";

const IDEAS: Record<string, [fr: string, en: string]> = {
  "Italian Game": ["Les Blancs visent f7, le point faible des Noirs, avec le fou en c4, et préparent c3 et d4 pour prendre le centre.", "White eyes f7, Black's weak point, with the bishop on c4, and prepares c3 and d4 to take the centre."],
  "Ruy Lopez": ["Le fou en b5 met la pression sur le cavalier c6, qui défend e5 : les Blancs gardent une tension durable au centre.", "The bishop on b5 pressures the c6 knight, which defends e5: White keeps lasting tension in the centre."],
  "Sicilian Defense": ["Les Noirs combattent le centre par le flanc avec ...c5 : partie déséquilibrée, les Blancs attaquent souvent au roi, les Noirs sur l'aile dame.", "Black fights for the centre from the flank with ...c5: an unbalanced game, White often attacks the king while Black plays on the queenside."],
  "French Defense": ["Les Noirs bâtissent la chaîne e6-d5 et contre-attaquent ensuite le centre blanc avec ...c5. Le fou de cases blanches est leur pièce à gérer.", "Black builds the e6-d5 chain and then hits White's centre with ...c5. The light-squared bishop is the piece to handle."],
  "Caro-Kann Defense": ["Les Noirs préparent ...d5 avec ...c6, une structure solide, et sortent le fou de cases blanches avant de fermer avec ...e6.", "Black prepares ...d5 with ...c6, a solid structure, and develops the light-squared bishop before closing with ...e6."],
  "Scandinavian Defense": ["Les Noirs défient tout de suite le pion e4 avec ...d5. Après la reprise de la dame, il s'agit de la mettre à l'abri en gagnant du temps.", "Black challenges the e4 pawn at once with ...d5. After recapturing with the queen, the point is to place it safely while gaining time."],
  "Queen's Gambit Declined": ["Les Noirs tiennent le centre avec ...e6 et ...d5 sans prendre le pion c4 : position solide, le fou c8 est à libérer.", "Black holds the centre with ...e6 and ...d5 without taking on c4: a solid position, the c8 bishop is the piece to free."],
  "Queen's Gambit Accepted": ["Les Noirs prennent le pion c4 et le rendent au bon moment pour obtenir un jeu libre. Les Blancs le reprennent et occupent le centre.", "Black takes the c4 pawn and gives it back at the right time for free play. White regains it and occupies the centre."],
  "Slav Defense": ["Avec ...c6, les Noirs soutiennent d5 en gardant la diagonale du fou de cases blanches ouverte, qu'ils sortent avant ...e6.", "With ...c6, Black supports d5 while keeping the light-squared bishop's diagonal open, developing it before ...e6."],
  "Semi-Slav Defense": ["Les Noirs combinent ...c6 et ...e6 : très solide, mais le fou c8 reste enfermé. Les ruptures ...dxc4 et ...e5 libèrent le jeu.", "Black combines ...c6 and ...e6: very solid, but the c8 bishop stays shut in. The breaks ...dxc4 and ...e5 free the position."],
  "King's Indian Defense": ["Les Noirs laissent les Blancs bâtir un grand centre, puis l'attaquent avec ...e5 ou ...c5. Le fou en g7 est leur pièce clé.", "Black lets White build a big centre and then attacks it with ...e5 or ...c5. The g7 bishop is the key piece."],
  "Nimzo-Indian Defense": ["Le fou en b4 cloue le cavalier c3 pour empêcher e4. Les Blancs choisissent entre gagner la paire de fous et une structure plus souple.", "The bishop on b4 pins the c3 knight to stop e4. White chooses between winning the bishop pair and a more flexible structure."],
  "London System": ["Les Blancs jouent d4, Ff4, e3, c3 et Cf3 quelle que soit la réponse : un schéma simple à connaître, le fou sorti avant e3.", "White plays d4, Bf4, e3, c3 and Nf3 whatever Black does: a simple scheme to know, with the bishop out before e3."],
  "English Opening": ["Avec 1.c4, les Blancs contrôlent d5 depuis le flanc et gardent le choix de la structure : jeu souple, souvent par transposition.", "With 1.c4, White controls d5 from the flank and keeps the choice of structure: flexible play, often by transposition."],
  "Scotch Game": ["Les Blancs ouvrent le centre tout de suite avec d4 et obtiennent de l'espace et une initiative en développement.", "White opens the centre immediately with d4 and gets space and a development lead."],
  "Petrov's Defense": ["Au lieu de défendre e5, les Noirs contre-attaquent le pion e4 avec ...Cf6 : une défense solide et symétrique, qui demande de connaître l'ordre des coups.", "Instead of defending e5, Black counter-attacks the e4 pawn with ...Nf6: a solid, symmetrical defence that needs the right move order."],
  "Vienna Game": ["Avec 2.Cc3, les Blancs gardent f4 en réserve : une attaque de style gambit roi, avec un développement plus sûr.", "With 2.Nc3, White keeps f4 in reserve: a King's Gambit-style attack with safer development."],
  "King's Gambit Accepted": ["Les Blancs sacrifient le pion f pour ouvrir la colonne f et dominer le centre. Les Noirs gardent le pion s'ils défendent bien.", "White sacrifices the f-pawn to open the f-file and dominate the centre. Black keeps the pawn if they defend well."],
  "Pirc Defense": ["Les Noirs laissent le centre aux Blancs et le contestent ensuite depuis les flancs, avec le fou fianchetté en g7.", "Black lets White have the centre and challenges it later from the flanks, with the bishop fianchettoed on g7."],
  "Alekhine Defense": ["Le cavalier attaque e4 et provoque l'avance des pions blancs. Les Noirs comptent ensuite les attaquer comme des cibles.", "The knight attacks e4 and provokes White's pawn advances. Black then aims to attack them as targets."],
  "Dutch Defense": ["Avec ...f5, les Noirs contrôlent e4 et visent l'initiative sur l'aile roi, au prix d'une position un peu plus fragile.", "With ...f5, Black controls e4 and aims for the initiative on the kingside, at the cost of a slightly looser position."],
  "Grünfeld Defense": ["Les Noirs laissent les Blancs occuper le centre avec des pions, puis le frappent avec ...c5 et le fou g7 en fianchetto.", "Black lets White occupy the centre with pawns and then strikes it with ...c5 and the fianchettoed g7 bishop."],
  "Catalan Opening": ["Le fou fianchetté en g2 pèse sur la grande diagonale et sur c6 : les Blancs gardent une pression durable avec peu de risque.", "The fianchettoed g2 bishop weighs on the long diagonal and on c6: White keeps lasting pressure with little risk."],
  "Philidor Defense": ["Les Noirs défendent e5 avec ...d6 : position solide mais un peu passive, à manier avec une bonne sortie des pièces.", "Black defends e5 with ...d6: solid but a little passive, to be handled with good piece development."],
  "Four Knights Game": ["Développement naturel des quatre cavaliers : une partie symétrique et calme, où la précision du milieu de jeu décide.", "Natural development of all four knights: a calm, symmetrical game where middlegame precision decides."],
  "Bishop's Opening": ["Le fou en c4 vise f7 tout en gardant le choix du plan : transposer en partie italienne ou en gambit.", "The bishop on c4 eyes f7 while keeping the choice of plan: transposing to an Italian or a gambit."],
  "Queen's Indian Defense": ["Le fou en b7 contrôle e4 depuis la grande diagonale : les Noirs obtiennent une position solide et flexible.", "The b7 bishop controls e4 along the long diagonal: Black gets a solid, flexible position."],
  "Modern Defense": ["Les Noirs fianchettent le fou en g7 sans occuper le centre et attendent le moment d'attaquer les pions blancs.", "Black fianchettoes the bishop on g7 without occupying the centre and waits to attack White's pawns."],
};

/** The family's idea (Lichess name) in the active language, or null if it is not written. */
/**
 * What the side that gives the pawn gets for it, by opening name (Lichess spelling, first match wins) and the colour that plays the gambit.
 * Only the well-known gambits are written: the others fall back to the general sentence.
 */
const GAMBIT_RETURNS: { name: RegExp; giver: "w" | "b"; fr: string; en: string }[] = [
  { name: /Evans Gambit/, giver: "w", fr: "Avec c3 et d4, tu gagnes du temps contre le fou noir et tu bâtis un grand centre, avec des lignes ouvertes vers le roi adverse.", en: "With c3 and d4 you gain time against the black bishop and build a big centre, with open lines towards the enemy king." },
  { name: /Danish Gambit/, giver: "w", fr: "Pour un ou deux pions, tu obtiens deux fous sur des diagonales ouvertes qui visent f7 et g7, et un développement très rapide.", en: "For a pawn or two you get two bishops on open diagonals aiming at f7 and g7, and very quick development." },
  { name: /Smith-Morra/, giver: "w", fr: "Tu as la colonne c ouverte pour tes tours, un développement rapide et une pression durable sur les cases d6 et f7.", en: "You have the c-file for your rooks, quick development and lasting pressure on d6 and f7." },
  { name: /G[öo]ring Gambit|Scotch Gambit/, giver: "w", fr: "Le centre s'ouvre, tes pièces sortent avec tempo et le fou c4 vise f7.", en: "The centre opens, your pieces come out with tempo and the bishop on c4 aims at f7." },
  { name: /Muzio/, giver: "w", fr: "Tu sacrifies une pièce pour une attaque rapide sur la colonne f, contre un roi noir resté au centre.", en: "You give a piece for a quick attack on the f-file against a black king still in the centre." },
  { name: /King's Gambit/, giver: "w", fr: "Tu veux éliminer le pion e5 pour bâtir un grand centre avec d4, et la colonne f ouverte sert ta tour. Le prix à payer : un roi un peu moins protégé.", en: "You want to remove the e5 pawn to build a big centre with d4, and the open f-file serves your rook. The price is a slightly less protected king." },
  { name: /Vienna (Gambit|Game)/, giver: "w", fr: "Avec f4, tu ouvres la colonne f et tu t'appuies sur le cavalier c3 pour viser le centre.", en: "With f4 you open the f-file and rely on the knight on c3 to hit the centre." },
  { name: /Blackmar-Diemer/, giver: "w", fr: "Tu obtiens la colonne f ouverte, un développement rapide et des attaques contre le roi adverse avec le fou c4 et le cavalier g5.", en: "You get the open f-file, quick development and attacks on the enemy king with the bishop on c4 and the knight on g5." },
  { name: /Sicilian Defense: Wing Gambit/, giver: "w", fr: "Le pion b détourne le pion c5 : tu gagnes un grand centre avec d4 et la colonne a pour ta tour.", en: "The b-pawn deflects the c5 pawn: you win a big centre with d4 and the a-file for your rook." },
  { name: /Halloween Gambit/, giver: "w", fr: "Tu sacrifies un cavalier pour un centre fort avec e4 et d4 et de l'initiative. Les Noirs qui connaissent la réponse gardent pourtant l'avantage.", en: "You give a knight for a strong centre with e4 and d4 and the initiative. Black, if they know the answer, still keep the advantage." },
  { name: /Fried Liver/, giver: "w", fr: "Après Cxf7 et Fxf7+, le roi noir est tiré au centre et tu l'attaques avec tes pièces développées.", en: "After Nxf7 and Bxf7+ the black king is pulled to the centre and you attack it with your developed pieces." },
  { name: /Jerome Gambit/, giver: "w", fr: "Tu sacrifies deux pièces pour tirer le roi noir au centre. Ce gambit est surtout une arme de surprise.", en: "You give two pieces to drag the black king to the centre. This gambit is mostly a surprise weapon." },
  { name: /Haag Gambit/, giver: "w", fr: "Avec c3 et d4, tu ouvres le centre contre un roi noir qui n'a pas encore roqué, avec une avance de développement.", en: "With c3 and d4 you open the centre against a black king that has not castled yet, with a lead in development." },
  { name: /Dinic Gambit/, giver: "w", fr: "Tu cherches un développement rapide et une attaque sur e4 et f7 contre un adversaire pris au dépourvu. Ce gambit est peu solide si les Noirs se défendent bien.", en: "You look for quick development and an attack on e4 and f7 against an unprepared opponent. This gambit is not very sound if Black defends well." },
  { name: /^Benko Gambit/, giver: "b", fr: "Tu ouvres les colonnes a et b pour tes tours et ton fou g7 pèse sur la grande diagonale : cette compensation dure jusqu'en finale.", en: "You open the a- and b-files for your rooks and your g7 bishop presses on the long diagonal: this compensation lasts into the endgame." },
  { name: /Budapest Gambit/, giver: "b", fr: "Tu te développes vite et tu pèses sur le pion e5, que tu reprends souvent avec ...Cg4 et ...Cxe5.", en: "You develop quickly and press on the e5 pawn, which you often win back with ...Ng4 and ...Nxe5." },
  { name: /Albin Countergambit/, giver: "b", fr: "Ton pion d4 gêne le développement blanc et reste un pion avancé dangereux, soutenu par ...Fe6 et ...Cge7.", en: "Your d4 pawn cramps White's development and stays a dangerous advanced pawn, backed by ...Be6 and ...Nge7." },
  { name: /Latvian Gambit/, giver: "b", fr: "Tu mises sur l'initiative et le jeu tactique, mais ton propre roi est aussi exposé.", en: "You rely on the initiative and tactical play, but your own king is exposed too." },
  { name: /Englund Gambit/, giver: "b", fr: "Tu comptes sur des pièges rapides. Si les Blancs les évitent, ce gambit donne peu de compensation.", en: "You count on quick traps. If White avoids them, this gambit gives little compensation." },
  { name: /Elephant Gambit/, giver: "b", fr: "Tu ouvres le centre avec ...d5 pour te développer vite, mais ce gambit est peu sûr.", en: "You open the centre with ...d5 to develop quickly, but this gambit is not very safe." },
  { name: /Stafford Gambit/, giver: "b", fr: "Tu te développes très vite et tu comptes sur des pièges avec ...Fc5, ...Dh4 et ...Cxe4. Bien préparés, les Blancs gardent pourtant l'avantage.", en: "You develop very quickly and count on traps with ...Bc5, ...Qh4 and ...Nxe4. Well prepared, White still keeps the advantage." },
  { name: /Portuguese Gambit/, giver: "b", fr: "Tu te développes vite avec ...Cf6 et ...Fg4, et tu récupères souvent le pion d5 ensuite.", en: "You develop quickly with ...Nf6 and ...Bg4, and often win the d5 pawn back afterwards." },
  { name: /Marshall Attack/, giver: "b", fr: "Tu donnes le pion pour une attaque durable sur le roi blanc, avec des pièces très actives.", en: "You give the pawn for a lasting attack on the white king, with very active pieces." },
  { name: /Two Knights Defense, Polerio/, giver: "b", fr: "Tu gagnes du temps en attaquant le fou c4 avec ...Ca5, puis ...c6 et ...e4 te donnent un développement rapide et de l'initiative.", en: "You gain time by attacking the c4 bishop with ...Na5, then ...c6 and ...e4 give you quick development and the initiative." },
  { name: /Traxler/, giver: "b", fr: "Tu contre-attaques f2 et le roi blanc, qui reste au centre : la position est très tranchante.", en: "You counterattack f2 and the white king, which stays in the centre: the position is very sharp." },
];

/** What the gambit gives in return: written for the well-known gambits, general otherwise. */
function gambitReturn(name: string, color: "w" | "b"): string {
  const known = GAMBIT_RETURNS.find((g) => g.giver === color && g.name.test(name));
  if (known) return L(known.fr, known.en);
  return L("En échange, tu gagnes du temps de développement et l'initiative.", "In return you gain development time and the initiative.");
}

/**
 * At the end of a line learned by heart, a player who is down material has not blundered: the line is a gambit.
 * Said once the round is over, so that the missing pawn is not taken for a mistake. Empty when material is level or better,
 * or when the line stops on a capture (a recapture may be pending: the imbalance is not a sacrifice).
 * `name` is the opening's Lichess name: a well-known gambit says what it gives in return.
 */
export function gambitNote(fen: string, color: "w" | "b", lastSan = "", name = ""): string {
  if (lastSan.includes("x")) return "";
  let balance: number;
  let outcome: number;
  try {
    const chess = new Chess(fen);
    const other = color === "w" ? "b" : "w";
    balance = materialOf(chess, color) - materialOf(chess, other);
    // It is the opponent's turn: what the captures that follow leave (a pawn left en prise is lost one move later).
    outcome = chess.turn() === other ? -captureValue(chess, -Infinity, Infinity, 6) : balance;
  } catch { return ""; }
  if (outcome > -1) return "";
  const back = gambitReturn(name, color);
  if (balance > -1) return L(
    `Ce dernier coup laisse un pion en prise exprès : c'est le prix de cette ligne, un gambit. ${back} Ce n'est pas une erreur de ta part.`,
    `That last move leaves a pawn hanging on purpose: that is the price of this line, a gambit. ${back} It is not a mistake on your part.`,
  );
  return L(
    `Tu as donné du matériel exprès : c'est le prix de cette ligne, un gambit. ${back} L'adversaire peut garder son avantage s'il se défend bien : ce n'est pas une erreur de ta part.`,
    `You gave up material on purpose: that is the price of this line, a gambit. ${back} Your opponent may keep the extra material if they defend well: it is not a mistake on your part.`);
}

/** Material balance for the side to move once the captures are played out (quiescence: standing pat is allowed). */
function captureValue(chess: Chess, alpha: number, beta: number, depth: number): number {
  const us = chess.turn();
  let best = materialOf(chess, us) - materialOf(chess, us === "w" ? "b" : "w");
  if (depth === 0 || best >= beta) return best;
  alpha = Math.max(alpha, best);
  for (const move of chess.moves({ verbose: true })) {
    if (!move.captured) continue;
    chess.move(move);
    const score = -captureValue(chess, -beta, -alpha, depth - 1);
    chess.undo();
    if (score > best) best = score;
    if (best >= beta) break;
    alpha = Math.max(alpha, best);
  }
  return best;
}

export function openingIdea(family: string): string | null {
  const idea = IDEAS[family];
  return idea ? L(idea[0], idea[1]) : null;
}

/**
 * What Stockfish says about the position at the end of the exercise, from the player's point of view (centipawns; ±90,000 and beyond: announced mate, not a value in pawns).
 * Thresholds in common use: under 0.3 pawn = equal, up to 1 = slight advantage, up to 2.5 = clear advantage.
 */
export function positionVerdict(userCp: number): string {
  if (userCp >= 90000) return L("tu as un mat forcé", "you have a forced mate");
  if (userCp <= -90000) return L("l'adversaire a un mat forcé", "your opponent has a forced mate");
  const size = Math.abs(userCp);
  if (size < 30) return L("position égale", "equal position");
  const you = userCp > 0;
  if (size < 100) return you ? L("léger avantage pour toi", "slightly better for you") : L("léger avantage pour l'adversaire", "slightly better for your opponent");
  if (size < 250) return you ? L("avantage net pour toi", "clearly better for you") : L("avantage net pour l'adversaire", "clearly better for your opponent");
  return you ? L("avantage décisif pour toi", "decisive advantage for you") : L("avantage décisif pour l'adversaire", "decisive advantage for your opponent");
}

/** The families that have a text: the screen presents them first. */
export const FEATURED_FAMILIES: readonly string[] = Object.keys(IDEAS);
