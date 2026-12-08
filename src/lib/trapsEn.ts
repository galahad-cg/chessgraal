import { inFrench } from "./hints/core";
import type { Trap } from "./traps";

/** English (British) version of the traps' texts; French stays in `traps.ts`. */
const TRAPS_EN: Record<string, { name: string; idea: string; defence: string; parades?: Record<string, string> }> = {
  berger: {
    name: "Scholar’s mate",
    idea: "The f7 pawn is defended only by the king, while the queen and the bishop both aim at it.",
    defence: "3…g6 drives the queen away (or 3…Qe7 defends f7).",
    parades: {
      g6: "3…g6 attacks the queen. After 4.Qf3, 4…Nf6 blocks the f-file: f7 is safe and Black is fine.",
      Qe7: "3…Qe7 defends f7: White’s queen has nothing left to aim at and must retreat.",
    },
  },
  legal: {
    name: "Légal’s trap",
    idea: "Sacrifice the queen: if Black takes it, Bxf7+ then Nd5 give a mate with three minor pieces.",
    defence: "4…Nc6 or 4…Nf6: develop a piece instead of playing 4…g6.",
    parades: {
      "Nc6": "4…Nc6 develops a piece and eyes e5: 4…g6 is not needed. After 5.h3 Bxf3 6.Qxf3 the game remains playable.",
      "Nf6": "4…Nf6 controls d5: Légal’s mate is gone. After 5.h3 Be6 the bishops are exchanged.",
    },
  },
  fegatello: {
    name: "Fried Liver Attack (Two Knights Defense)",
    idea: "The knight is sacrificed on f7 to drag the black king into the centre: it has to stay near the d5 knight, pinned by the bishop, and a single slip means mate.",
    defence: "5…Na5! instead of recapturing on d5. After 6.Nxf7, Black has to find 7…Ke6 then 8…Nb4.",
    parades: {
      "Na5": "5…Na5! attacks the c4 bishop instead of recapturing on d5. After 6.Bb5+ c6 7.dxc6 bxc6, Black is a pawn down but has active pieces, and the sacrifice on f7 is gone.",
    },
  },
  "caro-kann": {
    name: "Smothered mate in the Caro-Kann",
    idea: "The knight on d7 blocks the king’s escape: Nd6 is checkmate, smothered by its own pieces.",
    defence: "5…e6: the f8 bishop guards d6.",
    parades: {
      "e6": "5…e6 opens the f8 bishop’s diagonal, so it guards d6: Nd6 is no longer mate. Black can then play …Ngf6 safely.",
      "Ndf6": "5…Ndf6 frees d7 for the king and attacks the e4 knight: the smothered mate is no longer possible.",
    },
  },
  petrov: {
    name: "Trap in the Petrov",
    idea: "The knight uncovers the queen’s check on the e-file while attacking the black queen: it is won for a knight.",
    defence: "4…Qe7 (or 4…d5): do not leave the e-file open in front of the king.",
    parades: {
      "Qe7": "4…Qe7: after 5.Qxe4 d6 the e5 knight is attacked and Black wins the piece back. The game is balanced.",
    },
  },
  "ma-ligne": {
    name: "Mate in 12 after 4…f6?",
    idea: "After 4…f6?, the black king is exposed: successive checks by the queen and the bishop until mate on f7.",
    defence: "4…d6!: the e5 knight is driven away and Black recaptures on e4.",
    parades: {
      "d6": "4…d6! drives the e5 knight away. After 5.Nf3 d5 Black has restored the centre without exposing the king.",
      "d5": "4…d5 supports the e4 knight and opens the c8 bishop’s diagonal; the exchange of knights relieves Black.",
    },
  },
  opera: {
    name: "The Opera Game (Morphy)",
    idea: "After 9…b5?, Morphy opens the lines with sacrifices: a pin on the d-file, then a queen sacrifice for a mate with the rook and the bishop.",
    defence: "9…Na6: bring out the b8 knight instead of playing 9…b5?; Black is already in trouble.",
    parades: {
      "Na6": "9…Na6 brings out the hemmed-in knight. Black is still behind in development, but Morphy’s combination no longer happens.",
    },
  },
  "magnus-smith": {
    name: "Magnus Smith trap",
    idea: "The bishop sacrificed on f7 deflects the king: with the d-file open, the white queen takes the black queen.",
    defence: "8…Ng4 (instead of 8…dxe5?): the knight leaves the attacked square without opening the d-file.",
    parades: {
      "Ng4": "8…Ng4: the knight leaves the attacked square without opening the d-file. After 9.Bf4, 9…d5 counter-attacks in the centre.",
      "Nd7": "8…Nd7: after 9.exd6 Ne5 10.O-O Qxd6 Black has won the pawn back but is slightly worse.",
    },
  },
  tarrasch: {
    name: "Tarrasch trap (Ruy Lopez)",
    idea: "The d5 pawn is pinned by the b3 bishop against the queen on e6: if Black recaptures on e4, Bxe6 wins the queen.",
    defence: "11…Nxd4: exchange the knight instead of playing 11…Qd7?.",
    parades: {
      "Nxd4": "11…Nxd4 exchanges the knight that was attacking the e6 bishop. After 12.cxd4 Bf5 the bishop comes out and protects the e4 knight.",
      "Nxe5": "11…Nxe5 takes the e5 pawn: Black has a balanced game.",
    },
  },
  siberian: {
    name: "Siberian trap (Smith-Morra)",
    idea: "The c7 queen eyes h2 along the open diagonal and the g4 knight supports it: after 9.h3?, Nd4 threatens Nxe2+ and Qh2#.",
    defence: "9.Rd1: do not push the h-pawn, which frees h2 for the queen.",
    parades: {
      "Rd1": "9.Rd1: the rook takes the d-file without pushing the h-pawn. After 9…Bc5 10.Nb5 the black queen must retreat to b8 and White is doing well.",
    },
  },
  hollandaise: {
    name: "Dutch mate (1.d4 f5)",
    idea: "After 4.e4!, the d1–h5 diagonal is open: if Black takes the bishop, Qh5 is mate, the f5 pawn having already left f7.",
    defence: "4…Nf6: the knight controls h5.",
    parades: {
      "Nf6": "4…Nf6 controls h5: the mate on h5 is gone. After 5.e5 e6 6.Bg3 f4 Black drives the bishop away.",
      "Bg7": "4…Bg7 declines the sacrifice: without …gxh4 there is no mate on h5.",
    },
  },
  elephant: {
    name: "Elephant trap (Queen’s Gambit Declined)",
    idea: "The d7 knight pinned the g5 bishop: after 6.Nxd5? Nxd5!, 7.Bxd8 Bb4+ 8.Qd2 Bxd2+ gives back the queen and Black wins a piece for a pawn.",
    defence: "6.Bxf6 or 6.e3: do not take the d5 pawn.",
    parades: {
      "e3": "6.e3: White does not take the d5 pawn and simply continues developing.",
      "Bxf6": "6.Bxf6 exchanges the pinning piece before thinking about d5: the Elephant trap is gone and the game is roughly equal.",
    },
  },
  halosar: {
    name: "Halosar trap (Budapest Gambit)",
    idea: "The e5 knight threatens Nd3; if White takes the b4 bishop, Nd3 is mate: the king has no square left.",
    defence: "8.e3: the f1 bishop controls d3; do not take the b4 bishop.",
    parades: {
      "e3": "8.e3: the f1 bishop controls d3, so there is no mate on d3. The exchanges that follow are safe.",
      "Bxe5": "8.Bxe5 removes the knight that threatens Nd3: after the exchanges on e5 and d2 the game is equal.",
    },
  },
  blackburne: {
    name: "Blackburne-Shilling trap",
    idea: "The d4 knight and the g5 queen aim at g2 and e4: if White takes the pawns, the white king is mated by a knight.",
    defence: "4.Nxd4 exd4 5.O-O: exchange the knight instead of taking on e5.",
    parades: {
      "Nxd4": "4.Nxd4 exd4 5.O-O: exchanging the d4 knight removes the …Nxf3+ threat; White keeps a slight edge.",
      "O-O": "4.O-O puts the king safe first. After 4…Nxf3+ 5.Qxf3 there is no trap on g2 any more.",
    },
  },
  noe: {
    name: "Noah’s Ark trap",
    idea: "The b5 and c4 pawns shut in the b3 bishop: it can no longer escape and will be won for two pawns.",
    defence: "To avoid it, play 5.O-O or 5.c3 instead of 5.d4, and do not recapture on d4 with the queen.",
    parades: {
      "c3": "8.c3 attacks the d4 pawn without recapturing with the queen: the b3 bishop keeps its diagonal and cannot be shut in.",
    },
  },
  fou: {
    name: "Fool’s mate",
    idea: "The advanced f- and g-pawns open the h4–e1 diagonal: the black queen arrives on h4 and the white king has no square.",
    defence: "Do not weaken the king with f3 and g4: play e4 or d4 on the first move.",
    parades: {
      "e4": "2.e4 takes the centre. If 2…Qh4+, 3.g3 blocks the check.",
      "Nc3": "2.Nc3 develops a piece without pushing the g-pawn. If 2…Qh4+, 3.g3 blocks the check.",
    },
  },
  englund: {
    name: "Englund trap (Englund Gambit)",
    idea: "The b4 bishop attacks the c3 bishop, which guards the a1 rook: after the exchange on c3, Qxa1+ wins the rook.",
    defence: "6.Nc3 instead of 6.Bc3?: the knight guards the rook and the gambit stays in White’s favour.",
    parades: {
      "Nc3": "6.Nc3 vacates b1: the d1 queen then guards the a1 rook and the gambit stays in White’s favour.",
    },
  },
  lasker: {
    name: "Lasker trap (Albin Counter-Gambit)",
    idea: "The under-promotion fxg1=N+ gains a tempo: after Bg4+ the queen takes on d1, and the g1 rook cannot recapture because the f1 bishop blocks it.",
    defence: "6.fxe3: do not take the b4 bishop and keep the structure.",
    parades: {
      "fxe3": "6.fxe3: White recaptures the pawn without taking the b4 bishop. After 6…Qh4+ 7.g3 Qe4 8.Nf3 the game is balanced.",
    },
  },
  "gambit-dame-accepte": {
    name: "Queen’s Gambit Accepted trap",
    idea: "After …cxb5, the f3 queen attacks the a8 rook along the open diagonal: Black can neither defend nor protect it, and Qxa8 wins a rook.",
    defence: "Do not play 3…b5?: prefer 3…e6 or 3…Nf6; and after a4 c6 axb5, do not recapture cxb5.",
    parades: {
      "Nf6": "Instead of recapturing on b5, 5…Nf6 develops a knight: the c6 pawn stays put and closes the diagonal between the white queen and the a8 rook.",
      "e6": "5…e6 prepares …Nf6 and …Be7 without recapturing on b5: the c6 pawn shields the a8 rook.",
    },
  },
  "caro-deux-cavaliers": {
    name: "Trap in the Caro-Kann (Two Knights Attack)",
    idea: "The f7 pawn is no longer held: Nxf7 wins the h8 rook, and if Kxf7 then Qxe6+ followed by Qf7# is mate.",
    defence: "10…Qe7: the queen guards f7 and the c4 bishop no longer aims at anything.",
    parades: {
      "Qe7": "10…Qe7 defends f7: Nxf7 is no longer possible. Black is slightly worse but saves the h8 rook.",
    },
  },
  "jeu-du-centre-fourchette": {
    name: "Centre Game trap (Qa5+ fork)",
    idea: "After …c5, the a5–e1 diagonal is open: 4.Bb5? lures the bishop to b5, where Qa5+ attacks both the king and the bishop; the bishop falls.",
    defence: "4.Bc4 (or 4.c3): do not develop the bishop to b5 while the black queen can come to a5 with check.",
    parades: {
      "Bc4": "4.Bc4: the bishop is no longer exposed to the …Qa5+ fork, as it is not on b5.",
      "c3": "4.c3 closes the a5–e1 diagonal: …Qa5+ no longer does anything.",
    },
  },
};

/** Explanation of a parade of a trap in the active language. */
export function paradeNote(trap: Trap, reply: string): string {
  const fallback = trap.parades?.find((parade) => parade.reply === reply)?.note ?? "";
  return inFrench() ? fallback : TRAPS_EN[trap.id]?.parades?.[reply] ?? fallback;
}

/** Name, idea and counter of a trap in the active language. */
export function trapText(trap: Trap): { name: string; idea: string; defence: string } {
  if (inFrench()) return trap;
  return TRAPS_EN[trap.id] ?? trap;
}
