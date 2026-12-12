/**
 * Opening traps: a line played from the starting position, where one plays White and Black makes
 * a mistake (`mistakePly`) that leads to a mate or to winning the queen. Each line is validated by the tests (legality, expected ending).
 */
import { Chess } from "chess.js";
import { readStoredJson } from "./storageSafety";

/**
 * Opponent's variation: at ply `ply`, they can play `reply` instead of the main line's move without saving their position.
 * The continuation is that of the main line, unless `then` gives another (e.g. the king flees to the other side and still gets mated).
 */
export type TrapVariant = { ply: number; reply: string; then?: string[] };

/** A reply that avoids the trap, shown in Discovery: it replaces the opponent's faulty move (`mistakePly`), then `then` continues the line. */
export type TrapParade = { reply: string; then?: string[]; note: string };

export type Trap = {
  id: string;
  name: string;
  /** Targeted outcome: “mat” (mate), “dame” (winning the opposing queen) or “piece” (winning a piece). */
  goal: "mat" | "dame" | "piece";
  /** The player's side: the one setting the trap. */
  side: "w" | "b";
  /** Complete line in SAN notation from the starting position; White plays the even indices. */
  moves: string[];
  /** Index (0 = 1.e4) of the opponent's faulty move. */
  mistakePly: number;
  /** Alternative opponent replies that do not save them (at most one per game). */
  variants?: readonly TrapVariant[];
  /** Why the trap works. */
  idea: string;
  /** What the opponent must play instead. */
  defence: string;
  /** Playable versions of that defence (Discovery); optional, `defence` stays the written summary. */
  parades?: readonly TrapParade[];
};

export const TRAPS: readonly Trap[] = [
  {
    id: "berger",
    name: "Mat du berger",
    goal: "mat",
    side: "w",
    moves: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"],
    mistakePly: 5,
    variants: [{ ply: 3, reply: "Be7" }, { ply: 3, reply: "Bc5" }, { ply: 3, reply: "d6" }, { ply: 5, reply: "Nge7" }, { ply: 5, reply: "d6" }],
    idea: "Le pion f7 n’est défendu que par le roi, alors que la dame et le fou le visent.",
    defence: "3…g6 chasse la dame (ou 3…Qe7 défend f7).",
    parades: [
      { reply: "g6", then: ["Qf3", "Nf6", "Ne2"], note: "3…g6 attaque la dame. Après 4.Df3, 4…Cf6 bloque la colonne f : f7 est protégé et les Noirs sont bien." },
      { reply: "Qe7", then: ["Qd1"], note: "3…De7 défend f7 : la dame blanche n’a plus rien à viser et doit se replier." },
    ],
  },
  {
    id: "legal",
    name: "Piège de Légal",
    goal: "mat",
    side: "w",
    moves: ["e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6", "Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#"],
    mistakePly: 7,
    variants: [{ ply: 9, reply: "f6", then: ["Bf7+", "Ke7", "Nd5#"] }, { ply: 9, reply: "Ne7", then: ["Bxf7#"] }],
    idea: "Sacrifier la dame : si les Noirs la prennent, Bxf7+ puis Nd5 donnent un mat avec trois pièces mineures.",
    defence: "4…Nc6 ou 4…Nf6 : développer une pièce au lieu de jouer 4…g6.",
    parades: [
      { reply: "Nc6", then: ["h3", "Bxf3", "Qxf3"], note: "4…Cc6 développe une pièce et surveille e5 : le coup 4…g6 n’est pas nécessaire. Après 5.h3 Fxf3 6.Dxf3, la partie reste jouable." },
      { reply: "Nf6", then: ["h3", "Be6", "Bxe6", "fxe6"], note: "4…Cf6 contrôle d5 : le mat de Légal n’existe plus. Après 5.h3 Fe6, les fous s’échangent." },
    ],
  },
  {
    id: "fegatello",
    name: "Attaque Fegatello (Défense des deux cavaliers)",
    goal: "mat",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Nxd5", "Nxf7", "Kxf7", "Qf3+", "Ke6", "Nc3", "Kd6", "Qxd5+", "Ke7", "Qf7+", "Kd6", "Ne4#"],
    mistakePly: 9,
    variants: [{ ply: 13, reply: "Kg8", then: ["Bxd5+", "Qxd5", "Qxd5+", "Be6", "Qxe6#"] }, { ply: 15, reply: "Kd7" }, { ply: 15, reply: "Bd6", then: ["Bxd5+", "Kd7", "Qf5+", "Ke8", "Qf7#"] }],
    idea: "Le cavalier se sacrifie en f7 pour attirer le roi noir au centre : il doit rester près du cavalier d5, cloué par le fou, et un seul faux pas suffit pour être mat.",
    defence: "5…Na5! au lieu de reprendre en d5. Après 6.Nxf7, il faut trouver 7…Ke6 puis 8…Nb4.",
    parades: [
      { reply: "Na5", then: ["Bb5+", "c6", "dxc6", "bxc6"], note: "5…Ca5! attaque le fou c4 au lieu de reprendre en d5. Après 6.Fb5+ c6 7.dxc6 bxc6, les Noirs ont un pion de moins mais des pièces actives, et le sacrifice en f7 n’existe plus." },
    ],
  },
  {
    id: "caro-kann",
    name: "Mat étouffé de la Caro-Kann",
    goal: "mat",
    side: "w",
    moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Nd7", "Qe2", "Ngf6", "Nd6#"],
    mistakePly: 9,
    variants: [{ ply: 9, reply: "Nh6" }, { ply: 9, reply: "g6" }, { ply: 9, reply: "h6" }],
    idea: "Le cavalier en d7 gêne la fuite du roi : Nd6 donne échec et mat, étouffé par ses propres pièces.",
    defence: "5…e6 : le fou f8 garde la case d6.",
    parades: [
      { reply: "e6", then: ["Bd2", "Ngf6", "Nf3"], note: "5…e6 ouvre la diagonale du fou f8, qui garde alors d6 : Cd6 n’est plus mat. Les Noirs peuvent ensuite jouer …Cgf6 sans danger." },
      { reply: "Ndf6", then: ["Nf3", "Nxe4", "Qxe4", "Nf6"], note: "5…Cdf6 libère la case d7 pour le roi et attaque le cavalier e4 : le mat étouffé n’est plus possible." },
    ],
  },
  {
    id: "petrov",
    name: "Piège dans la Pétrov",
    goal: "dame",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nf6", "Nxe5", "Nxe4", "Qe2", "Nf6", "Nc6+", "Qe7", "Nxe7"],
    mistakePly: 7,
    variants: [{ ply: 7, reply: "Nc6", then: ["Nxc6", "Qe7", "Nxe7"] }],
    idea: "Le cavalier découvre l’échec de la dame sur la colonne e en attaquant la dame noire : elle est gagnée pour un cavalier.",
    defence: "4…Qe7 (ou 4…d5) : ne pas laisser la colonne e ouverte devant le roi.",
    parades: [
      { reply: "Qe7", then: ["Qxe4", "d6", "d4", "dxe5", "dxe5", "Nc6"], note: "4…De7 : après 5.Dxe4 d6, le cavalier e5 est attaqué et les Noirs récupèrent la pièce. La partie est équilibrée." },
    ],
  },
  {
    id: "ma-ligne",
    name: "Mat en 12 après 4…f6?",
    goal: "mat",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nf6", "d4", "Nxe4", "Nxe5", "f6", "Qh5+", "g6", "Nxg6", "hxg6", "Qxg6+", "Ke7", "Qxe4+", "Kf7", "Bc4+", "Kg7", "Qg4+", "Kh7", "Qh5+", "Kg7", "Qf7#"],
    mistakePly: 7,
    variants: [{ ply: 21, reply: "Bh6", then: ["Qxh6#"] }],
    idea: "Après 4…f6?, le roi noir est exposé : échecs successifs de la dame et du fou jusqu’au mat sur f7.",
    defence: "4…d6! : le cavalier e5 est chassé et les Noirs reprennent e4.",
    parades: [
      { reply: "d6", then: ["Nf3", "d5", "Bd3", "Be7"], note: "4…d6! chasse le cavalier e5. Après 5.Cf3 d5, les Noirs ont rétabli le centre sans exposer leur roi." },
      { reply: "d5", then: ["Bd3", "Nd7", "Nxd7", "Bxd7"], note: "4…d5 soutient le cavalier e4 et ouvre la diagonale du fou c8. L’échange des cavaliers soulage les Noirs." },
    ],
  },
  {
    id: "opera",
    name: "Partie de l’Opéra (Morphy)",
    goal: "mat",
    side: "w",
    moves: ["e4", "e5", "Nf3", "d6", "d4", "Bg4", "dxe5", "Bxf3", "Qxf3", "dxe5", "Bc4", "Nf6", "Qb3", "Qe7", "Nc3", "c6", "Bg5", "b5", "Nxb5", "cxb5", "Bxb5+", "Nbd7", "O-O-O", "Rd8", "Rxd7", "Rxd7", "Rd1", "Qe6", "Bxd7+", "Nxd7", "Qb8+", "Nxb8", "Rd8#"],
    mistakePly: 17,
    variants: [{ ply: 29, reply: "Kd8", then: ["Qb8+", "Ke7", "Qe8#"] }],
    idea: "Après 9…b5?, Morphy ouvre les lignes par des sacrifices : clouage sur la colonne d, puis sacrifice de la dame pour un mat avec la tour et le fou.",
    defence: "9…Na6 : sortir le cavalier b8 au lieu de jouer 9…b5? Les Noirs sont déjà en difficulté.",
    parades: [
      { reply: "Na6", then: ["Bxf6", "gxf6", "Bxa6", "bxa6"], note: "9…Ca6 sort le cavalier enclavé. Les Noirs restent en retard de développement, mais la combinaison de Morphy n’a plus lieu." },
    ],
  },
  {
    id: "magnus-smith",
    name: "Piège Magnus Smith",
    goal: "dame",
    side: "w",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "Nc6", "Bc4", "g6", "Nxc6", "bxc6", "e5", "dxe5", "Bxf7+", "Kxf7", "Qxd8"],
    mistakePly: 15,
    variants: [{ ply: 11, reply: "a6" }, { ply: 11, reply: "h6" }],
    idea: "Le fou sacrifié en f7 détourne le roi : la colonne d étant ouverte, la dame blanche prend la dame noire.",
    defence: "8…Ng4 (au lieu de 8…dxe5?) : le cavalier quitte la case attaquée sans ouvrir la colonne d.",
    parades: [
      { reply: "Ng4", then: ["Bf4", "d5", "Nxd5", "Bg7"], note: "8…Cg4 : le cavalier quitte la case attaquée sans ouvrir la colonne d. Après 9.Ff4, 9…d5 contre-attaque au centre." },
      { reply: "Nd7", then: ["exd6", "Ne5", "O-O", "Qxd6"], note: "8…Cd7 : après 9.exd6 Ce5 10.O-O Dxd6, les Noirs ont récupéré le pion mais restent un peu moins bien." },
    ],
  },
  {
    id: "tarrasch",
    name: "Piège de Tarrasch (Ruy Lopez)",
    goal: "piece",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Nxe4", "d4", "b5", "Bb3", "d5", "dxe5", "Be6", "c3", "Be7", "Re1", "O-O", "Nd4", "Qd7", "Nxe6", "Qxe6", "Rxe4"],
    mistakePly: 21,
    idea: "Le pion d5 est cloué par le fou b3 contre la dame e6 : si les Noirs reprennent sur e4, Bxe6 gagne la dame.",
    defence: "11…Nxd4 : échanger le cavalier au lieu de jouer 11…Qd7?.",
    parades: [
      { reply: "Nxd4", then: ["cxd4", "Bf5", "f3", "Ng5"], note: "11…Cxd4 échange le cavalier qui attaquait le fou e6. Après 12.cxd4, 12…Ff5 sort le fou et protège le cavalier e4." },
      { reply: "Nxe5", then: ["f3", "Bh4", "g3"], note: "11…Cxe5 reprend le pion e5 : les Noirs ont un jeu équilibré." },
    ],
  },
  {
    id: "siberian",
    name: "Piège sibérien (Smith-Morra)",
    goal: "mat",
    side: "b",
    moves: ["e4", "c5", "d4", "cxd4", "c3", "dxc3", "Nxc3", "Nc6", "Nf3", "e6", "Bc4", "Qc7", "O-O", "Nf6", "Qe2", "Ng4", "h3", "Nd4", "Nxd4", "Qh2#"],
    mistakePly: 16,
    variants: [
      { ply: 16, reply: "Bb3", then: ["Nd4", "Nxd4", "Qxh2#"] },
      { ply: 16, reply: "Nh4", then: ["Qxh2#"] },
      { ply: 16, reply: "Nd2", then: ["Qxh2#"] },
      { ply: 18, reply: "Ng5" },
      { ply: 18, reply: "Nh4" },
    ],
    idea: "La dame c7 vise h2 par la diagonale ouverte et le cavalier g4 la soutient : après 9.h3?, Nd4 menace Nxe2+ et Qh2#.",
    defence: "9.Rd1 : ne pas pousser le pion h, qui libère h2 pour la dame.",
    parades: [
      { reply: "Rd1", then: ["Bc5", "Nb5", "Qb8"], note: "9.Td1 : la tour prend la colonne d sans pousser le pion h. Après 9…Fc5 10.Cb5, la dame noire doit se replier en b8 et les Blancs sont bien." },
    ],
  },
  {
    id: "hollandaise",
    name: "Mat de la Hollandaise (1.d4 f5)",
    goal: "mat",
    side: "w",
    moves: ["d4", "f5", "Bg5", "h6", "Bh4", "g5", "e4", "gxh4", "Qh5#"],
    mistakePly: 7,
    variants: [{ ply: 7, reply: "Nc6" }, { ply: 7, reply: "c6" }],
    idea: "Après 4.e4!, la diagonale d1-h5 est ouverte : si les Noirs prennent le fou, Qh5 est mat, le pion f5 ayant déjà quitté f7.",
    defence: "4…Nf6 : le cavalier contrôle h5.",
    parades: [
      { reply: "Nf6", then: ["e5", "e6", "Bg3", "f4"], note: "4…Cf6 contrôle h5 : le mat en h5 n’existe plus. Après 5.e5 e6 6.Fg3 f4, les Noirs chassent le fou." },
      { reply: "Bg7", then: ["Bg3", "Nc6", "h4", "f4"], note: "4…Fg7 n’accepte pas le sacrifice : sans la prise …gxh4, il n’y a plus de mat en h5." },
    ],
  },
  {
    id: "elephant",
    name: "Piège de l’éléphant (Gambit dame refusé)",
    goal: "piece",
    side: "b",
    moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Nbd7", "cxd5", "exd5", "Nxd5", "Nxd5", "Bxd8", "Bb4+", "Qd2", "Bxd2+", "Kxd2", "Kxd8"],
    mistakePly: 10,
    idea: "Le cavalier d7 clouait le fou g5 : après 6.Nxd5? Nxd5!, 7.Bxd8 Bb4+ 8.Qd2 Bxd2+ rend la dame et les Noirs gagnent une pièce pour un pion.",
    defence: "6.Bxf6 ou 6.e3 : ne pas prendre le pion d5.",
    parades: [
      { reply: "e3", then: ["Be7", "Bd3", "O-O"], note: "6.e3 : on ne prend pas le pion d5, le développement se poursuit normalement." },
      { reply: "Bxf6", then: ["Nxf6", "e3", "Bd6"], note: "6.Fxf6 échange la pièce clouante avant de penser à d5 : le piège de l’éléphant n’a plus lieu et le jeu est à peu près égal." },
    ],
  },
  {
    id: "halosar",
    name: "Piège Halosar (Gambit Budapest)",
    goal: "mat",
    side: "b",
    moves: ["d4", "Nf6", "c4", "e5", "dxe5", "Ng4", "Bf4", "Nc6", "Nf3", "Bb4+", "Nbd2", "Qe7", "a3", "Ngxe5", "axb4", "Nd3#"],
    mistakePly: 14,
    variants: [{ ply: 10, reply: "Nfd2" }, { ply: 14, reply: "Bg3" }, { ply: 14, reply: "Bg5" }],
    idea: "Le cavalier e5 menace Nd3. Si les Blancs prennent le fou b4, Nd3 est mat : le roi n’a plus de case.",
    defence: "8.e3 : le fou f1 contrôle d3. Ne pas prendre le fou b4.",
    parades: [
      { reply: "e3", then: ["Nxf3+", "gxf3", "Bxd2+", "Qxd2"], note: "8.e3 : le fou f1 contrôle d3, donc plus de mat en d3. Les échanges qui suivent sont sans danger." },
      { reply: "Bxe5", then: ["Nxe5", "Nxe5", "Bxd2+", "Qxd2", "Qxe5"], note: "8.Fxe5 supprime le cavalier qui menace Cd3 : après les échanges sur e5 et d2, le jeu est égal." },
    ],
  },
  {
    id: "blackburne",
    name: "Piège Blackburne-Shilling",
    goal: "mat",
    side: "b",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4", "Nxe5", "Qg5", "Nxf7", "Qxg2", "Rf1", "Qxe4+", "Be2", "Nf3#"],
    mistakePly: 6,
    variants: [
      { ply: 4, reply: "Bb5" },
      { ply: 8, reply: "Nxd7" },
      { ply: 8, reply: "Nc6" },
      { ply: 10, reply: "Bb3", then: ["Qxe4+", "Qe2", "Qxe2#"] },
      { ply: 10, reply: "Bd5", then: ["Qxh1#"] },
    ],
    idea: "Le cavalier d4 et la dame g5 visent g2 et e4 : si les Blancs prennent les pions, le roi blanc est mat par un cavalier.",
    defence: "4.Nxd4 exd4 5.O-O : échanger le cavalier au lieu de prendre e5.",
    parades: [
      { reply: "Nxd4", then: ["exd4", "O-O", "Nf6"], note: "4.Cxd4 exd4 5.O-O : en échangeant le cavalier d4, on supprime la menace …Cxf3+. Les Blancs gardent un léger avantage." },
      { reply: "O-O", then: ["Nxf3+", "Qxf3", "Qf6"], note: "4.O-O met d’abord le roi à l’abri. Après 4…Cxf3+ 5.Dxf3, il n’y a plus de piège sur g2." },
    ],
  },
  {
    id: "noe",
    name: "Piège de l’arche de Noé",
    goal: "piece",
    side: "b",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "d6", "d4", "b5", "Bb3", "Nxd4", "Nxd4", "exd4", "Qxd4", "c5", "Qd5", "Be6", "Qc6+", "Bd7", "Qd5", "c4"],
    mistakePly: 14,
    idea: "Les pions b5 et c4 enferment le fou b3 : il ne peut plus s’échapper et sera gagné pour deux pions.",
    defence: "pour l’éviter, jouer 5.O-O ou 5.c3 au lieu de 5.d4, et ne pas reprendre sur d4 avec la dame.",
    parades: [
      { reply: "c3", then: ["dxc3", "Nxc3", "Be6", "Bxe6"], note: "8.c3 attaque le pion d4 sans reprendre à la dame : le fou b3 garde sa diagonale et ne risque pas d’être enfermé." },
    ],
  },
  {
    id: "fou",
    name: "Mat du fou",
    goal: "mat",
    side: "b",
    moves: ["f3", "e5", "g4", "Qh4#"],
    mistakePly: 2,
    variants: [{ ply: 0, reply: "g4", then: ["e5", "f3", "Qh4#"] }],
    idea: "Les pions f et g avancés ouvrent la diagonale h4–e1 : la dame noire arrive en h4 et le roi blanc n’a aucune case.",
    defence: "ne pas affaiblir le roi par f3 et g4 : jouer e4 ou d4 au premier coup.",
    parades: [
      { reply: "e4", then: ["Bc5", "c3", "d5", "d4"], note: "2.e4 reprend le centre. Si 2…Dh4+, 3.g3 pare l’échec." },
      { reply: "Nc3", then: ["Nf6", "d4", "exd4", "Qxd4"], note: "2.Cc3 développe une pièce sans pousser le pion g. Si 2…Dh4+, 3.g3 pare l’échec." },
    ],
  },
  {
    id: "englund",
    name: "Piège d’Englund (Gambit Englund)",
    goal: "piece",
    side: "b",
    moves: ["d4", "e5", "dxe5", "Nc6", "Nf3", "Qe7", "Bf4", "Qb4+", "Bd2", "Qxb2", "Bc3", "Bb4", "Qd2", "Bxc3", "Nxc3", "Qxa1+"],
    mistakePly: 10,
    idea: "Le fou b4 attaque le fou c3 qui garde la tour a1 : après l’échange sur c3, Qxa1+ gagne la tour.",
    defence: "6.Nc3 au lieu de 6.Bc3? : le cavalier garde la tour et le gambit reste à l’avantage des Blancs.",
    parades: [
      { reply: "Nc3", then: ["Bb4", "Rb1", "Qa3"], note: "6.Cc3 libère b1 : la dame d1 protège alors la tour a1 et le gambit reste à l’avantage des Blancs." },
    ],
  },
  {
    id: "lasker",
    name: "Piège de Lasker (Contre-gambit Albin)",
    goal: "dame",
    side: "b",
    moves: ["d4", "d5", "c4", "e5", "dxe5", "d4", "e3", "Bb4+", "Bd2", "dxe3", "Bxb4", "exf2+", "Ke2", "fxg1=N+", "Rxg1", "Bg4+", "Kf2", "Qxd1"],
    mistakePly: 10,
    idea: "La sous-promotion fxg1=N+ gagne un temps : après Bg4+ la dame prend d1, et la tour g1 ne peut pas reprendre car le fou f1 la bloque.",
    defence: "6.fxe3 : ne pas prendre le fou b4 et garder la structure.",
    parades: [
      { reply: "fxe3", then: ["Qh4+", "g3", "Qe4", "Nf3"], note: "6.fxe3 : on reprend le pion sans prendre le fou b4. Après 6…Dh4+ 7.g3 De4 8.Cf3, la partie est équilibrée." },
    ],
  },
  {
    id: "gambit-dame-accepte",
    name: "Piège du gambit dame accepté",
    goal: "piece",
    side: "w",
    moves: ["d4", "d5", "c4", "dxc4", "e3", "b5", "a4", "c6", "axb5", "cxb5", "Qf3", "a6", "Qxa8"],
    mistakePly: 9,
    idea: "Après ...cxb5, la dame f3 attaque la tour a8 par la diagonale ouverte : Noir ne peut ni la défendre ni la protéger, et Qxa8 gagne une tour.",
    defence: "ne pas jouer 3...b5? : préférer 3...e6 ou 3...Nf6. Et après a4 c6 axb5, ne pas reprendre cxb5.",
    parades: [
      { reply: "Nf6", then: ["Bxc4", "e6", "Nf3", "Bb7"], note: "Au lieu de reprendre en b5, 5…Cf6 développe un cavalier : le pion c6 reste en place et ferme la diagonale entre la dame blanche et la tour a8." },
      { reply: "e6", then: ["Bxc4", "Nf6", "Nf3", "Be7"], note: "5…e6 prépare …Cf6 et …Fe7 sans reprendre en b5 : le pion c6 protège la tour a8." },
    ],
  },
  {
    id: "caro-deux-cavaliers",
    name: "Piège dans la Caro-Kann (attaque des deux cavaliers)",
    goal: "piece",
    side: "w",
    moves: ["e4", "c6", "Nc3", "d5", "Nf3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6", "h4", "h6", "Ne5", "Bh7", "Qh5", "g6", "Bc4", "e6", "Qe2", "Nf6", "Nxf7", "Qe7", "Nxh8"],
    mistakePly: 19,
    idea: "Le pion f7 n’est plus tenu : Nxf7 gagne la tour h8, et si Kxf7 alors Qxe6+ suivi de Qf7# est mat.",
    defence: "10...Qe7 : la dame garde f7 et le fou c4 ne vise plus rien.",
    parades: [
      { reply: "Qe7", then: ["b3", "Nd7", "Nxd7", "Kxd7"], note: "10…De7 défend f7 : Cxf7 n’est plus possible. Les Noirs perdent un peu de terrain mais sauvent leur tour h8." },
    ],
  },
  {
    id: "jeu-du-centre-fourchette",
    name: "Piège du Jeu du centre (fourchette Da5+)",
    goal: "piece",
    side: "b",
    moves: ["e4", "e5", "d4", "exd4", "Nf3", "c5", "Bb5", "Qa5+", "c3", "Qxb5"],
    mistakePly: 6,
    idea: "Après ...c5, la diagonale a5–e1 est ouverte : 4.Fb5? attire le fou sur b5, où Da5+ attaque à la fois le roi et le fou. Le fou tombe.",
    defence: "4.Fc4 (ou 4.c3) : ne pas sortir le fou en b5 tant que la dame noire peut venir en a5 avec échec.",
    parades: [
      { reply: "Bc4", then: ["Nf6", "O-O", "Nc6", "Re1"], note: "4.Fc4 : le fou n’est plus exposé à la fourchette …Da5+, puisqu’il n’est pas en b5." },
      { reply: "c3", then: ["Nc6", "cxd4", "cxd4", "Nxd4"], note: "4.c3 ferme la diagonale a5–e1 : …Da5+ n’a plus d’effet." },
    ],
  },
];

/** Parity (0 = White, 1 = Black) of the line's indices that the user plays. */
export const userParity = (trap: Trap) => (trap.side === "w" ? 0 : 1);

/** Number of the user's moves in a line (by default, the main line). */
export const userMoveCount = (trap: Trap, line: readonly string[] = trap.moves) => line.filter((_, ply) => ply % 2 === userParity(trap)).length;

/** Complete line when the opponent plays the variation: the main line up to `ply`, then the reply and the continuation. */
export const variantLine = (trap: Trap, variant: TrapVariant): string[] => [...trap.moves.slice(0, variant.ply), variant.reply, ...(variant.then ?? trap.moves.slice(variant.ply + 1))];

/** Complete line when the opponent plays the parade instead of his faulty move. */
export const paradeLine = (trap: Trap, parade: TrapParade): string[] => [...trap.moves.slice(0, trap.mistakePly), parade.reply, ...(parade.then ?? [])];

/** Move label with its number: “3…Nf6” for Black, “4.Qxf7#” for White (`ply`: index in the line). */
export const numberedMove = (ply: number, san: string): string => `${Math.floor(ply / 2) + 1}${ply % 2 ? "…" : "."}${san}`;

export type TrapStep = { san: string; from: string; to: string; uci: string };

/** The moves of a line (from the starting position) with their origin and destination squares. */
export function lineSteps(line: readonly string[]): TrapStep[] {
  const chess = new Chess();
  return line.map((san) => {
    const move = chess.move(san);
    return { san: move.san, from: move.from, to: move.to, uci: move.from + move.to };
  });
}

/** Positions (FEN) before each move of a line, plus the final position. */
export function linePositions(line: readonly string[]): string[] {
  const chess = new Chess();
  const fens = [chess.fen()];
  for (const san of line) {
    chess.move(san);
    fens.push(chess.fen());
  }
  return fens;
}

export const trapSteps = (trap: Trap): TrapStep[] => lineSteps(trap.moves);
export const trapPositions = (trap: Trap): string[] => linePositions(trap.moves);

/** Expected move at position `ply`, or null once the line is over. */
export function expectedMove(trap: Trap, ply: number): TrapStep | null {
  return trapSteps(trap)[ply] ?? null;
}

/** `lastClean`: whether the last run was flawless (absent from older entries). */
export type TrapProgress = Record<string, { clean: number; played: number; last: string; lastClean?: boolean }>;
export const TRAPS_STORAGE_KEY = "chessgraal-traps-v1";

export function loadTrapProgress(): TrapProgress {
  try {
    const raw = readStoredJson(TRAPS_STORAGE_KEY, null);
    if (!raw || typeof raw !== "object") return {};
    const out: TrapProgress = {};
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
      const entry = value as { clean?: unknown; played?: unknown; last?: unknown; lastClean?: unknown };
      if (TRAPS.some((trap) => trap.id === id) && Number.isFinite(entry?.clean) && Number.isFinite(entry?.played)) {
        out[id] = { clean: Number(entry.clean), played: Number(entry.played), last: typeof entry.last === "string" ? entry.last : "", ...(typeof entry.lastClean === "boolean" ? { lastClean: entry.lastClean } : {}) };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Records a success (“clean”: without any mistake) and returns the updated progress. */
export function recordTrapResult(id: string, clean: boolean, now: number = Date.now()): TrapProgress {
  const progress = loadTrapProgress();
  const previous = progress[id] ?? { clean: 0, played: 0, last: "" };
  const next = { ...progress, [id]: { clean: previous.clean + (clean ? 1 : 0), played: previous.played + 1, last: new Date(now).toISOString(), lastClean: clean } };
  try {
    localStorage.setItem(TRAPS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The session's progress stays displayed if the storage is unavailable.
  }
  return next;
}
