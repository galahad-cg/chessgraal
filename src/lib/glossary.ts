import { L, inFrench } from "./hints/core";

/** Chess terms that Galahad uses: pressing one displays a short definition. Established names only. `name` (French) serves as the identifier; `label` is the name displayed in the active language. */
export type GlossaryEntry = { name: string; label: string; pattern: RegExp; definition: string };

type Source = { name: string; en: string; fr: RegExp; enPattern: RegExp; frDefinition: string; enDefinition: string };

const SOURCES: Source[] = [
  { name: "Fianchetto", en: "Fianchetto", fr: /fianchett(?:o|i)/i, enPattern: /fianchett(?:o|i)/i, frDefinition: "Le fou se place sur b2/g2 (b7/g7), derrière son pion avancé d’une case : il tire de loin sur la grande diagonale et sur le centre.", enDefinition: "The bishop sits on b2/g2 (b7/g7), behind its pawn pushed one square: it shoots down the long diagonal and at the centre." },
  { name: "Chaîne de pions", en: "Pawn chain", fr: /chaînes? de pions/i, enPattern: /pawn chains?/i, frDefinition: "Des pions liés en diagonale, chacun protégeant le suivant. On attaque une chaîne par sa base.", enDefinition: "Pawns linked on a diagonal, each protecting the next. A chain is attacked at its base." },
  { name: "Coup de rupture", en: "Pawn break", fr: /coups? de rupture/i, enPattern: /pawn breaks?/i, frDefinition: "Un coup de pion qui vient au contact de la structure de pions adverse pour l’ouvrir ou la briser.", enDefinition: "A pawn move that makes contact with the opponent’s pawn structure to open it or break it up." },
  { name: "Avant-poste", en: "Outpost", fr: /avant-postes?/i, enPattern: /outposts?/i, frDefinition: "Une case avancée qu’aucun pion adverse ne peut plus attaquer : une pièce, souvent un cavalier, s’y installe durablement.", enDefinition: "An advanced square that no enemy pawn can attack any more: a piece, often a knight, settles there for good." },
  { name: "Pion passé", en: "Passed pawn", fr: /pions? passés?/i, enPattern: /passed pawns?/i, frDefinition: "Un pion sans pion adverse devant lui, ni sur sa colonne ni sur les colonnes voisines. Une pièce peut encore l’arrêter.", enDefinition: "A pawn with no enemy pawn in front of it, on its own file or on the neighbouring files. A piece can still stop it." },
  { name: "Colonne ouverte", en: "Open file", fr: /colonnes? ouvertes?/i, enPattern: /open files?/i, frDefinition: "Une colonne sans aucun pion : les tours et la dame y circulent librement.", enDefinition: "A file with no pawns on it: rooks and the queen move along it freely." },
  { name: "Septième rangée", en: "Seventh rank", fr: /septième rangée/i, enPattern: /seventh rank|7th rank/i, frDefinition: "La rangée où les pions adverses sont au départ : une tour installée là les attaque et enferme souvent le roi.", enDefinition: "The rank where the enemy pawns start: a rook placed there attacks them and often shuts the king in." },
  { name: "Fourchette", en: "Fork", fr: /fourchettes?/i, enPattern: /\bfork(?:s|ing)?\b/i, frDefinition: "Une pièce attaque deux cibles à la fois : l’adversaire ne peut en sauver qu’une.", enDefinition: "One piece attacks two targets at once: the opponent can only save one." },
  { name: "Clouage", en: "Pin", fr: /clouages?|cloué(?:e|s|es)?(?![a-zà-ÿ])/i, enPattern: /\bpins?\b|\bpinned\b/i, frDefinition: "Une pièce ne peut pas bouger sans exposer derrière elle une pièce plus précieuse, ou le roi.", enDefinition: "A piece cannot move without exposing a more valuable piece behind it, or the king." },
  { name: "Enfilade", en: "Skewer", fr: /enfilades?|s’écarter/i, enPattern: /\bskewers?\b|must (?:capture or )?move away/i, frDefinition: "Attaque en ligne : la pièce de devant, la plus précieuse, doit s’écarter et laisse prendre celle de derrière.", enDefinition: "An attack along a line: the front piece, the more valuable one, must move away and lets the one behind it be captured." },
  { name: "Attaque à la découverte", en: "Discovered attack", fr: /(?:attaque|échec)s? à la découverte/i, enPattern: /discovered (?:attack|check)s?/i, frDefinition: "Une pièce s’écarte et démasque l’attaque d’une autre pièce, qui était cachée derrière elle.", enDefinition: "A piece moves away and unmasks the attack of another piece that was hidden behind it." },
  { name: "Double échec", en: "Double check", fr: /double échec/i, enPattern: /double checks?/i, frDefinition: "Deux pièces donnent échec en même temps : seul le roi peut répondre, en bougeant.", enDefinition: "Two pieces give check at the same time: only the king can answer, by moving." },
  { name: "Mat du couloir", en: "Back-rank mate", fr: /mat du couloir/i, enPattern: /back[- ]rank mate/i, frDefinition: "Mat sur la dernière rangée : le roi est enfermé derrière ses propres pions et une tour ou la dame l’attaque.", enDefinition: "Mate on the back rank: the king is shut in behind its own pawns and a rook or the queen attacks it." },
  { name: "Pièce piégée", en: "Trapped piece", fr: /pièces? piégées?/i, enPattern: /trapped pieces?/i, frDefinition: "Une pièce attaquée qui n’a plus aucune case sûre où fuir.", enDefinition: "An attacked piece with no safe square left to flee to." },
  { name: "Pièce en prise", en: "Hanging piece", fr: /en prise/i, enPattern: /\ben prise\b|\bhanging\b/i, frDefinition: "Une pièce ou un pion attaqué et insuffisamment défendu : on peut le prendre sans rien perdre en retour.", enDefinition: "A piece or pawn that is attacked and not defended enough: it can be taken without losing anything in return." },
  { name: "Surcharge", en: "Overloading", fr: /surcharg(?:e|és?|ées?)(?![a-zà-ÿ])/i, enPattern: /overload(?:s|ed|ing)?\b/i, frDefinition: "Un défenseur garde deux choses à la fois : il ne peut pas tout faire.", enDefinition: "A defender guards two things at once: it cannot do everything." },
  { name: "Déviation", en: "Deflection", fr: /déviations?/i, enPattern: /deflections?/i, frDefinition: "On attire un défenseur ailleurs pour frapper ce qu’il gardait.", enDefinition: "A defender is lured away so that what it guarded can be hit." },
  // Only inside the phrase « checks and captures » (the exercise question): a bare "check" or "capture" is too common in the comments to become a button everywhere.
  { name: "Échec", en: "Check", fr: /échecs?(?= et (?:tes|ses|leurs) prises?)/i, enPattern: /\bchecks?(?= and captures?\b)/i, frDefinition: "Un coup qui attaque le roi adverse : il doit y répondre tout de suite.", enDefinition: "A move that attacks the enemy king: it must be answered at once." },
  { name: "Prise", en: "Capture", fr: /(?<=échecs? et (?:tes|ses|leurs) )prises?/i, enPattern: /(?<=\bchecks? and )captures?\b/i, frDefinition: "Un coup qui enlève une pièce ou un pion adverse.", enDefinition: "A move that takes an enemy piece or pawn." },
  { name: "Théorie", en: "Theory", fr: /théorie/i, enPattern: /\btheory\b/i, frDefinition: "Les coups d’ouverture que les joueurs forts ont longuement étudiés et jouent de façon répétée.", enDefinition: "The opening moves that strong players have studied at length and play again and again." },
];

/** The terms in the active language: detection motif, name and definition change with it. */
export const GLOSSARY: GlossaryEntry[] = SOURCES.map((source) => ({
  name: source.name,
  get label() { return L(source.name, source.en); },
  get pattern() { return inFrench() ? source.fr : source.enPattern; },
  get definition() { return L(source.frDefinition, source.enDefinition); },
}));

export type GlossarySegment = string | { entry: GlossaryEntry; text: string };

/** Splits `text` into pieces of text and known terms (only the first occurrence of each term, so as not to overload the bubble). */
export function glossarySegments(text: string): GlossarySegment[] {
  const found = GLOSSARY.flatMap((entry) => {
    const match = entry.pattern.exec(text);
    return match ? [{ entry, start: match.index, end: match.index + match[0].length }] : [];
  }).sort((a, b) => a.start - b.start);
  const segments: GlossarySegment[] = [];
  let cursor = 0;
  for (const { entry, start, end } of found) {
    if (start < cursor) continue; // overlap: the earliest term wins
    if (start > cursor) segments.push(text.slice(cursor, start));
    segments.push({ entry, text: text.slice(start, end) });
    cursor = end;
  }
  if (cursor < text.length) segments.push(text.slice(cursor));
  return segments;
}
