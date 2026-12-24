import { L } from "./hints/core";

/**
 * What the solution of an endgame puzzle is for, when the board alone does not tell (waiting moves, pawn trades, king routes).
 * Written one by one from Stockfish's lines (depth 24 and more), keyed by position, side to move and solution; the comment is the puzzle's id.
 */
const NOTES: Record<string, () => string> = {
  // 0oMM6
  "8/8/3k2p1/3P1p2/1p3P1P/1P4K1/8/8 b d6d5": () => L("ton roi prend le centre, puis entre vers les pions b3 et f4", "your king takes the centre, then breaks through towards the pawns on b3 and f4"),
  // 15VJw
  "8/8/8/1p3kp1/1P6/5KP1/8/8 b g5g4": () => L("empêche son roi de venir en g4 prendre ton pion g5. Ton roi a ensuite le temps d’aller chercher le pion b4", "stops their king from coming to g4 to take your pawn on g5. Your king then has time to go after the pawn on b4"),
  // 12Xqj
  "8/8/1p3k1p/pPp2ppP/P1P2P2/4K3/6P1/8 b g5f4": () => L("après Kxf4 Ke6, son roi finit par manquer de bons coups et te laisse entrer en e5", "after Kxf4 Ke6, their king runs out of good moves and lets you in on e5"),
  // 0jcW1
  "8/8/4k2K/3p4/6P1/8/8/8 w g4g5": () => L("pousse le pion passé, qui va à dame avant le pion d5", "pushes the passed pawn, which queens before the pawn on d5"),
  // 1RlTm
  "8/8/6p1/1pk2p1p/1pP2P1P/1P1K2P1/8/8 w c4b5": () => L("éloigne son roi du centre. Le tien vient alors en d4 et gagne le pion b4", "draws their king away from the centre. Yours then comes to d4 and wins the pawn on b4"),
  // 0zut3
  "8/4k3/5p2/5P2/7K/8/8/8 w h4h5": () => L("le roi contourne par h6 puis g6 pour gagner le pion f6", "the king goes round by h6 then g6 to win the pawn on f6"),
  // 119my
  "8/6p1/p3p1kp/1p2P3/1P4PP/P5K1/8/8 b h6h5": () => L("attaque le pion g4. Après l’échange, ton roi passe par h6 et h5 pour prendre le pion h4", "attacks the pawn on g4. After the trade, your king goes through h6 and h5 to take the pawn on h4"),
  // 1KhKB
  "6r1/4k1P1/6K1/8/5P2/8/8/8 w f4f5": () => L("prépare f6+ puis f7 : sa tour ne peut pas arrêter deux pions passés liés", "prepares f6+ then f7: their rook cannot stop two connected passed pawns"),
  // 0M7Kt
  "8/p4p2/1p1Pk3/1p2P3/3P3p/2K3p1/P3R1P1/5r2 w d4d5": () => L("chasse le roi qui bloque tes pions. e6+ donne ensuite deux pions passés liés", "drives away the king that blocks your pawns. e6+ then gives you two connected passed pawns"),
  // 0V3Ow
  "8/8/8/p5RP/1k6/8/4K3/7r b a5a4": () => L("pousse le pion passé, que ton roi escorte vers a1", "pushes the passed pawn, which your king escorts towards a1"),
  // 1CuFH
  "8/6k1/p3p2p/1p1pp1p1/3P2P1/P1P2K1P/1P6/8 w d4e5": () => L("libère la case d4 pour ton roi, qui entre ensuite par c5", "frees d4 for your king, which then breaks through on c5"),
  // 0riGt
  "8/1P1r1Rp1/2k3P1/8/2pP4/p1K5/8/8 b d7b7": () => L("élimine le pion qui allait faire dame en b8. Il te reste un pion passé en a3, à deux cases de la promotion", "removes the pawn that was about to queen on b8. You still have a passed pawn on a3, two squares from promotion"),
  // 1KvxE
  "8/8/4pPk1/6p1/6Pp/4P2P/6K1/8 b g6f6": () => L("ton roi prend ensuite le centre par e5 et contourne ses pions", "your king then takes the centre through e5 and goes round their pawns"),
  // 1EB8y
  "8/1p2k2p/3p2p1/2PPp3/1P1n4/6P1/3K2BP/8 b d6c5": () => L("si bxc5, la fourchette Nb3+ gagne le pion c5", "if bxc5, the fork Nb3+ wins the pawn on c5"),
  // 0GVME
  "8/6p1/8/7R/8/5pkP/8/4n1K1 b f3f2": () => L("force Kf1. Puis Nf3 menace Nh2+, qui chasse le roi et fait passer le pion à dame", "forces Kf1. Then Nf3 threatens Nh2+, which drives the king away and lets the pawn queen"),
  // 1ct19
  "8/8/p7/2p1k1pp/P1P1p1P1/4K2P/5P2/8 b h5g4": () => L("prépare le zugzwang : après la reprise, a5 oblige son roi à s’écarter ou à perdre un pion", "prepares zugzwang: after the recapture, a5 makes their king step aside or lose a pawn"),
  // 0l23T
  "n7/1p3pp1/p2k4/3P2p1/1P1KBP1P/8/8/8 w f4g5": () => L("ouvre la voie à h5 puis h6, qui créent un pion passé à l’aile roi", "clears the way for h5 then h6, which create a passed pawn on the kingside"),
  // 1aBkS
  "8/p2k2p1/P3pp1p/2K1P3/4P1P1/7P/8/8 w e5f6": () => L("ouvre la position. Ton roi cherche ensuite à entrer par c6 ou d6", "opens the position. Your king then tries to break through on c6 or d6"),
  // 1H1ua
  "8/8/8/R2p1k2/2bK4/2P5/p7/8 b f5f4": () => L("le roi contourne le sien par f3 pour aller prendre le pion c3. Ton pion a2 retient sa tour sur la colonne a", "the king goes round theirs through f3 to take the pawn on c3. Your pawn on a2 ties their rook to the a-file"),
  // 0UVQ9
  "4k3/5R2/3PKp1p/7P/5p2/8/3r4/8 w d6d7": () => L("pousse le pion avec échec. Rf8+ puis Rc8+ le mènent à dame", "pushes the pawn with check. Rf8+ then Rc8+ bring it to queen"),
  // 0aS0s
  "8/8/5k2/5p1p/3K1p2/6PP/8/8 w g3f4": () => L("ton roi entre ensuite par c5 ou d5 et va gagner le pion f5", "your king then breaks through on c5 or d5 and goes on to win the pawn on f5"),
  // 09TTJ
  "8/8/8/Kpk5/p7/1P6/P7/8 b a4a3": () => L("évite l’échange en b3 et fixe le pion a2, que ton roi ira prendre", "avoids the trade on b3 and fixes the pawn on a2, which your king will go and take"),
  // 1W9rB
  "1k6/5pp1/PPK4p/8/2n2P2/6P1/8/8 w a6a7": () => L("donne le pion a. b7+ puis Kc7 assurent la promotion en b8", "gives up the a-pawn. b7+ then Kc7 make sure of the promotion on b8"),
  // 0TIc4
  "8/8/6p1/7p/8/5KP1/7P/5k2 b g6g5": () => L("gagne de l’espace. Ton roi passe ensuite derrière ses pions par g1 pour les prendre", "gains space. Your king then goes behind their pawns through g1 to take them"),
  // 05FD9
  "8/p7/2pp4/8/2KPk3/1PP5/8/8 b a7a5": () => L("lance le pion a. Après b4, a4 en fait un pion passé", "sets the a-pawn going. After b4, a4 makes it a passed pawn"),
  // 0l9vU
  "8/8/2p4k/p2p1PpP/P2P4/8/5K2/8 b h6h5": () => L("élimine son pion passé h5. Ton pion passé g5 éloigne ensuite son roi du centre", "removes their passed pawn on h5. Your passed pawn on g5 then draws their king away from the centre"),
  // 0B5xF
  "8/8/3k4/1p3Kp1/2p3P1/PP6/8/8 w b3c4": () => L("après la reprise, ton pion a3 devient un pion passé. Ton roi vient ensuite arrêter le pion c4", "after the recapture, your pawn on a3 becomes a passed pawn. Your king then comes to stop the pawn on c4"),
  // 0rGip
  "8/8/6R1/8/5p1P/4k3/r7/5K2 b a2a1": () => L("force son roi à s’écarter. f3+ puis f2 mènent le pion à dame", "forces their king to step aside. f3+ then f2 lead the pawn to queen"),
  // 12kUF
  "8/6pp/7P/p5P1/2k1K3/Pp6/1P6/8 b g7h6": () => L("écarte hxg7, qui menait son pion à dame", "rules out hxg7, which was leading their pawn to queen"),
  // 1NfEe
  "8/8/2R5/1P6/4p3/2Pk4/7r/4K3 b h2h1": () => L("force son roi à s’écarter. e3+ puis e2 mènent le pion à dame", "forces their king to step aside. e3+ then e2 lead the pawn to queen"),
  // 0xZlp
  "8/8/8/6P1/4p2R/5k2/1r6/4K3 b b2b1": () => L("force son roi à s’écarter. e3+ puis e2 mènent le pion à dame", "forces their king to step aside. e3+ then e2 lead the pawn to queen"),
  // 0DVty
  "8/8/8/p1k3pp/3p3P/P2K1PP1/8/8 b g5h4": () => L("après la reprise, a4 bloque le pion a3 et son roi finit par manquer de bons coups", "after the recapture, a4 blocks the pawn on a3 and their king runs out of good moves"),
  // 0nHtB
  "6R1/7r/8/3kp3/8/R3p3/4KpP1/8 b h7h1": () => L("soutient la case f1, où ton pion f2 menace de faire dame", "supports f1, where your pawn on f2 threatens to queen"),
  // 0nOXt
  "8/7p/5p2/2b1p1pP/k1p1P1P1/2P2P2/1BK5/8 b c5e3": () => L("prive son fou de la case c1. Ton roi entre ensuite par a3 ou b3", "takes c1 away from their bishop. Your king then breaks through on a3 or b3"),
  // 09BPn
  "8/8/p2k4/1p1p1p1p/1P2P2P/P2KP1P1/8/8 b f5e4": () => L("ton roi peut entrer par e5. d4 fera ensuite du pion e4 un pion passé", "your king can come in on e5. d4 will then make the e4-pawn a passed pawn"),
  // 0WkkZ
  "4k3/R7/5K2/4P3/6p1/8/8/6r1 w a7a8": () => L("écarte son roi. e6+ puis Rd8+ ouvrent la route au pion e", "drives their king away. e6+ then Rd8+ clear the way for the e-pawn"),
  // 0aEgm
  "8/8/1P4kp/4K3/5P2/6P1/8/7b w e5e6": () => L("le roi soutient la poussée du pion f. Ton pion b6 retient le fou, qui doit garder b7", "the king supports the advance of the f-pawn. Your pawn on b6 ties down the bishop, which has to guard b7"),
  // 0T3OF
  "8/5k2/2p3pp/2P1Kp2/4P2P/5P2/8/8 b f5e4": () => L("après la reprise, ton roi vient en e6 et le sien doit reculer", "after the recapture, your king comes to e6 and theirs has to step back"),
  // 1fqlN
  "8/p1r2pk1/2P1p1p1/5q1p/5P1P/3Q1KP1/P1R5/8 w d3f5": () => L("ton roi, désormais à l’abri, peut escorter le pion passé c6 par d4 et c5", "your king, now safe, can escort the passed pawn on c6 through d4 and c5"),
  // 1irc8
  "8/1k3bp1/8/PPKpP1p1/6P1/7P/8/8 w a5a6": () => L("donne le pion a. b6+ puis Kc6 escortent le pion b", "gives up the a-pawn. b6+ then Kc6 escort the b-pawn"),
  // 05pky
  "8/8/8/2p1p3/2N2k2/5p2/8/5K2 b f4e4": () => L("protège le pion e5. Ton roi va ensuite en d4 chasser le cavalier", "protects the pawn on e5. Your king then goes to d4 to drive the knight away"),
  // 1GW8w
  "6k1/1p4p1/4pp2/p1p1P2p/P1P2K1P/1P2P1P1/8/8 w e5f6": () => L("après gxf6, e4 puis e5 ouvrent le chemin à ton roi", "after gxf6, e4 then e5 clear the way for your king"),
  // 0DoNL
  "5k2/1R6/7p/4KP1r/8/8/8/8 w e5e6": () => L("quitte la cinquième rangée, où sa tour clouait le pion f5. Rb8+ puis f6 le font avancer", "leaves the fifth rank, where their rook pinned the pawn on f5. Rb8+ then f6 move it forward"),
  // 0AbVJ
  "8/5pk1/3K4/3pPp2/3B4/2P3p1/8/8 b f5f4": () => L("tes pions passés liés f4 et g3 avancent ensemble. Son fou ne peut pas les arrêter tous les deux", "your connected passed pawns on f4 and g3 advance together. Their bishop cannot stop them both"),
};

/** The written explanation of this solution, or null. */
export function endgameNote(fen: string, uci: string): string | null {
  return NOTES[`${fen.split(" ").slice(0, 2).join(" ")} ${uci}`]?.() ?? null;
}

/** Number of written explanations: a test checks that each one still belongs to a puzzle. */
export const ENDGAME_NOTE_KEYS = Object.keys(NOTES);
