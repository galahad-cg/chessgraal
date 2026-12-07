/**
 * French reading of the Lichess opening names, built from the usual chess words (« Najdorf Variation » → « variante Najdorf »).
 * A word that is neither listed here nor a head noun is a proper name or a nickname: it is kept as it is.
 */
import { frenchSan } from "./reviewFormat";

type Gender = 0 | 1; // masculine, feminine
type Forms = [string, string];

const HEADS: Record<string, [string, Gender]> = {
  Variation: ["variante", 1],
  Gambit: ["gambit", 0],
  Defense: ["défense", 1],
  Attack: ["attaque", 1],
  Line: ["ligne", 1],
  System: ["système", 0],
  Countergambit: ["contre-gambit", 0],
  Counterattack: ["contre-attaque", 1],
  Formation: ["formation", 1],
  Trap: ["piège", 0],
  Opening: ["ouverture", 1],
  Game: ["partie", 1],
};
const HEADED = new RegExp(`^(.*?)\\s*\\b(${Object.keys(HEADS).join("|")})( Accepted| Declined| Deferred| Reversed)?$`);

/** Agreed with the head noun. */
const ADJECTIVES: Record<string, Forms> = {
  Classical: ["classique", "classique"], "Semi-Classical": ["semi-classique", "semi-classique"], "Neo-Classical": ["néo-classique", "néo-classique"],
  Modern: ["moderne", "moderne"], "Neo-Modern": ["néo-moderne", "néo-moderne"],
  Normal: ["normal", "normale"], Standard: ["standard", "standard"], Traditional: ["traditionnel", "traditionnelle"], Original: ["original", "originale"],
  Orthodox: ["orthodoxe", "orthodoxe"], "Neo-Orthodox": ["néo-orthodoxe", "néo-orthodoxe"],
  Main: ["principal", "principale"], Closed: ["fermé", "fermée"], Open: ["ouvert", "ouverte"],
  Symmetrical: ["symétrique", "symétrique"], Symmetric: ["symétrique", "symétrique"], "Ultra-Symmetrical": ["ultra-symétrique", "ultra-symétrique"],
  Positional: ["positionnel", "positionnelle"], Quiet: ["tranquille", "tranquille"], Slow: ["lent", "lente"], Sharp: ["tranchant", "tranchante"],
  Dynamic: ["dynamique", "dynamique"], Flexible: ["flexible", "flexible"], Fluid: ["fluide", "fluide"], Forcing: ["forçant", "forçante"],
  Rare: ["rare", "rare"], Long: ["long", "longue"], Short: ["court", "courte"], Old: ["ancien", "ancienne"], Full: ["complet", "complète"],
  Primitive: ["primitif", "primitive"], Provincial: ["provincial", "provinciale"], Compromised: ["compromis", "compromise"],
  Forgotten: ["oublié", "oubliée"], Improved: ["amélioré", "améliorée"], "Fully Accepted": ["entièrement accepté", "entièrement acceptée"],
  Accelerated: ["accéléré", "accélérée"], Hyperaccelerated: ["hyper-accéléré", "hyper-accélérée"],
  Delayed: ["différé", "différée"], Deferred: ["différé", "différée"], "Ultra-Delayed": ["ultra-différé", "ultra-différée"],
  Accepted: ["accepté", "acceptée"], Declined: ["refusé", "refusée"], Reversed: ["inversé", "inversée"], Defensive: ["défensif", "défensive"],
  Central: ["central", "centrale"], Wild: ["sauvage", "sauvage"], Double: ["double", "double"],
  English: ["anglais", "anglaise"], French: ["français", "française"], Sicilian: ["sicilien", "sicilienne"], Italian: ["italien", "italienne"],
  Spanish: ["espagnol", "espagnole"], Scotch: ["écossais", "écossaise"], Scandinavian: ["scandinave", "scandinave"], Dutch: ["hollandais", "hollandaise"],
  Russian: ["russe", "russe"], Yugoslav: ["yougoslave", "yougoslave"], Austrian: ["autrichien", "autrichienne"], Czech: ["tchèque", "tchèque"],
  Hungarian: ["hongrois", "hongroise"], Polish: ["polonais", "polonaise"], German: ["allemand", "allemande"], Swedish: ["suédois", "suédoise"],
  Swiss: ["suisse", "suisse"], Norwegian: ["norvégien", "norvégienne"], Romanian: ["roumain", "roumaine"], Lithuanian: ["lituanien", "lituanienne"],
  Finnish: ["finlandais", "finlandaise"], Icelandic: ["islandais", "islandaise"], Bulgarian: ["bulgare", "bulgare"], Argentine: ["argentin", "argentine"],
  Argentinian: ["argentin", "argentine"], Armenian: ["arménien", "arménienne"], Australian: ["australien", "australienne"], American: ["américain", "américaine"],
  Chinese: ["chinois", "chinoise"], Danish: ["danois", "danoise"], Bavarian: ["bavarois", "bavaroise"], Baltic: ["balte", "balte"], Basque: ["basque", "basque"],
  Siberian: ["sibérien", "sibérienne"], Portuguese: ["portugais", "portugaise"], Ukrainian: ["ukrainien", "ukrainienne"], Valencian: ["valencien", "valencienne"],
  Mexican: ["mexicain", "mexicaine"], Kazakh: ["kazakh", "kazakhe"], Irish: ["irlandais", "irlandaise"], Catalan: ["catalan", "catalane"],
  Mediterranean: ["méditerranéen", "méditerranéenne"], Arctic: ["arctique", "arctique"], Westphalian: ["westphalien", "westphalienne"],
  Viennese: ["viennois", "viennoise"], Vienna: ["viennois", "viennoise"], Berlin: ["berlinois", "berlinoise"], Brazilian: ["brésilien", "brésilienne"],
  Indian: ["indien", "indienne"], "King's Indian": ["est-indien", "est-indienne"], "Queen's Indian": ["ouest-indien", "ouest-indienne"],
  "West Indian": ["ouest-indien", "ouest-indienne"], "Old Indian": ["vieil-indien", "vieille-indienne"], "Anglo-Indian": ["anglo-indien", "anglo-indienne"],
  Slav: ["slave", "slave"], "Semi-Slav": ["semi-slave", "semi-slave"], "Anglo-Slav": ["anglo-slave", "anglo-slave"], "Anglo-Scandinavian": ["anglo-scandinave", "anglo-scandinave"], "Anglo-Lithuanian": ["anglo-lituanien", "anglo-lituanienne"], "Anglo-Dutch": ["anglo-hollandais", "anglo-hollandaise"],
};

/** Complements that follow any head noun unchanged. */
const COMPLEMENTS: Record<string, string> = {
  Exchange: "d’échange", Advance: "d’avance", Retreat: "de repli", Development: "de développement", Transpositional: "de transposition",
  Fianchetto: "du fianchetto", "Double Fianchetto": "du double fianchetto", "Queen Fianchetto": "du fianchetto dame", "Queenside Fianchetto": "du fianchetto dame",
  "Two Knights": "des deux cavaliers", "Three Knights": "des trois cavaliers", "Four Knights": "des quatre cavaliers", "Italian Four Knights": "italienne des quatre cavaliers",
  "Two Pawns": "des deux pions", "Three Pawns": "des trois pions", "Three Pawn": "des trois pions", "Four Pawns": "des quatre pions", "Six Pawns": "des six pions",
  "Poisoned Pawn": "du pion empoisonné", "Pawn Sacrifice": "du sacrifice de pion", "Knight Sacrifice": "du sacrifice de cavalier", "Bishop Sacrifice": "du sacrifice de fou",
  "Pawn Push": "de la poussée de pion", "Pawn Storm": "de la tempête de pions", "Pawn Grab": "de la prise de pion", "Pawn Return": "avec restitution du pion",
  "Pawn Center": "du centre de pions", "Big Center": "du grand centre", "Small Center": "du petit centre", Center: "du centre", "Center Holding": "du maintien au centre",
  "Bishop's": "du fou", Bishop: "du fou", "King's Bishop": "du fou roi", "Modern Bishop's": "moderne du fou", "Bishop Check": "de l’échec du fou", Check: "avec échec",
  Knight: "du cavalier", Knights: "des cavaliers", "King's Knight": "du cavalier roi", "King's Knight's": "du cavalier roi", "Queen's Knight": "du cavalier dame",
  Queen: "de la dame", "King's Pawn": "du pion roi", Kingside: "à l’aile roi", Queenside: "à l’aile dame", Wing: "de l’aile", Flank: "de flanc",
  "Full Symmetry": "de la symétrie complète", "King Walk": "de la marche du roi", "King March": "de la marche du roi", Castling: "du roque",
  "Delayed Castling": "du roque différé", Endgame: "de la finale", Blockade: "de blocus", Battery: "de la batterie", Pin: "du clouage", Push: "de la poussée",
  "Rooks Swap": "de l’échange des tours", Counterthrust: "de contre-poussée", Gambit: "du gambit", Intermezzo: "du coup intermédiaire",
  Hedgehog: "du hérisson", Dragon: "du Dragon", Chameleon: "caméléon", Hippopotamus: "de l’hippopotame", Bayonet: "à la baïonnette",
  "Fried Liver": "Fegatello", "Beginner's": "des débutants", "Noah's Ark": "de l’arche de Noé",
  London: "de Londres", Moscow: "de Moscou", Leningrad: "de Leningrad", "St. Petersburg": "de Saint-Pétersbourg", Prague: "de Prague", Warsaw: "de Varsovie",
  Cracow: "de Cracovie", Cologne: "de Cologne", Copenhagen: "de Copenhague", Brussels: "de Bruxelles", Budapest: "de Budapest", Dresden: "de Dresde",
  Venice: "de Venise", Edinburgh: "d’Édimbourg", Seville: "de Séville", Lisbon: "de Lisbonne",
};

/** Words that qualify the rest of the name: « Delayed Alapin Variation » → « variante Alapin différée ». */
const LEADING = ["Accelerated", "Delayed", "Deferred", "Ultra-Delayed", "Closed", "Open", "Modern", "Classical", "Improved", "Old", "Reversed", "Original", "Wild"];

/** Segments whose French form is not the sum of their words. */
const WHOLE: Record<string, string> = {
  "Delayed Exchange": "variante d’échange différée", "Central Exchange": "échange central", "Central Break": "rupture centrale",
  "Deferred Fianchetto": "fianchetto différé", "Delayed Fianchetto": "fianchetto différé", "Immediate Fianchetto": "fianchetto immédiat",
  "Double Fianchetto": "double fianchetto", "Kingside Fianchetto": "fianchetto roi", "Classical Fianchetto": "fianchetto classique",
  "Accelerated Dragon": "Dragon accéléré", "Hyperaccelerated Dragon": "Dragon hyper-accéléré", "Chinese Dragon": "Dragon chinois",
  "Hungarian Dragon": "Dragon hongrois", "Reversed Dragon": "Dragon inversé", "Dragon Transfer": "transposition en Dragon",
  "Maróczy Bind": "étau Maróczy", "Metger Unpin": "déclouage Metger", "Unpin": "déclouage", "Fool's Mate": "mat du sot",
  "Bishop Sacrifice": "sacrifice de fou", "Delayed Bishop Sacrifice": "sacrifice de fou différé", "Double Pawn Sacrifice": "double sacrifice de pion",
  "Standard Development": "développement standard", "Early Deviations": "déviations précoces", "Early b3": "b3 précoce", "Rare Defenses": "défenses rares",
  "Modern Variations": "variantes modernes", "Correspondence Refutation": "réfutation par correspondance", "Chigorin Plan": "plan Chigorin",
  "Queen's Gambit Invitation": "invitation au gambit dame", "Slav Invitation": "invitation à la slave", "Sicilian Invitation": "invitation à la sicilienne",
  "Old Sicilian": "sicilienne ancienne", "Reversed Sicilian": "sicilienne inversée", "Reversed Closed Sicilian": "sicilienne fermée inversée",
  "Reversed French": "française inversée", "Reversed Spanish": "espagnole inversée", "Reversed Scandinavian": "scandinave inversée",
  "Blackmar's Second Gambit": "second gambit Blackmar", "First Jaenisch Variation": "première variante Jaenisch",
  "Simagin's Lesser Variation": "petite variante Simagin", "Bradford Attack Variation": "variante attaque Bradford", "Paulsen Attack Variation": "variante attaque Paulsen",
  "Queen's Pawn": "pion dame", "Poisoned Pawn Accepted": "pion empoisonné accepté", "Double Spanish": "double espagnole", "French Benoni": "Benoni française",
  "Old Benoni": "Benoni ancienne", "Sicilian Two Knights": "sicilienne des deux cavaliers", "Traditional Colle": "Colle traditionnel", "Anti-English": "variante anti-anglaise",
  "Eastern": "variante orientale", "Western": "variante occidentale", "Endgame Offer": "offre de finale", "Extended Bishop Swap": "échange de fous prolongé", "Sea-Cadet Mate": "mat Sea-Cadet", "Lesser Simagin (Spassky)": "petite variante Simagin (Spassky)",
  "Delayed .. Nc6": "...Nc6 différé", ".. a6 Sideline": "ligne secondaire ...a6",
};

const adjective = (word: string, gender: Gender): string | undefined => ADJECTIVES[word]?.[gender];

function headed(qualifier: string, head: string, gender: Gender): string {
  if (!qualifier) return head;
  if (COMPLEMENTS[qualifier]) return `${head} ${COMPLEMENTS[qualifier]}`;
  if (adjective(qualifier, gender)) return `${head} ${adjective(qualifier, gender)}`;
  const words = qualifier.split(" ");
  const [first, last] = [words[0], words[words.length - 1]];
  if (words.length > 1) {
    if (LEADING.includes(first)) return `${headed(words.slice(1).join(" "), head, gender)} ${adjective(first, gender)}`;
    const rest = words.slice(0, -1).join(" ");
    if (last === "Double") return `double ${headed(rest, head, gender)}`;
    if (last === "Defensive" || last === "Improved") return `${headed(rest, head, gender)} ${adjective(last, gender)}`;
    if (last === "Advance" || last === "Exchange") return `${headed(rest, `${head} ${COMPLEMENTS[last]}`, gender)}`;
  }
  // A proper name: only the English possessive is dropped (« Alapin's » → « Alapin »).
  return `${head} ${qualifier.replace(/(?:'s|(?<=s)')$/, "")}`;
}

/** One part of an opening name (between « : » and commas); a name without a known word is returned as it is. */
export function frenchWords(segment: string): string {
  if (WHOLE[segment]) return WHOLE[segment];
  if (segment.startsWith("with ")) return `avec ${frenchWords(segment.slice(5).replace(/ and /g, " et "))}`;
  const found = HEADED.exec(segment);
  if (found) {
    const [, qualifier, noun, suffix] = found;
    const [head, gender] = HEADS[noun];
    const name = headed(qualifier, head, gender);
    return suffix ? `${name} ${adjective(suffix.trim(), gender)}` : name;
  }
  const words = segment.split(" ");
  const rest = words.slice(0, -1).join(" ");
  const last = words[words.length - 1];
  if (rest) {
    // Without a head noun: « Declined » is said of a gambit, « Deferred » of a variation.
    if (last === "Accepted" || last === "Declined") return `${frenchWords(rest)} ${adjective(last, 0)}`;
    if (last === "Deferred") return `${frenchWords(rest)} ${adjective(last, 1)}`;
    if (last === "Transfer") return `transposition ${rest}`;
    if (last === "Hybrid") return `hybride ${rest}`;
    if (last === "Invitation") return `invitation ${rest}`;
    if (last === "Sacrifice") return `sacrifice ${rest.replace(/'s$/, "")}`;
    if (rest.endsWith("Move") && last === "Order") return rest === "Move" ? "ordre de coups" : `ordre de coups ${frenchWords(rest.slice(0, -5))}`;
    if (words[0] === "Reversed") return `${frenchWords(words.slice(1).join(" "))} inversée`;
  }
  return segment;
}

/** A variation: a bare word (« Closed », « Yugoslav ») is said of a variation. */
export function frenchSegment(segment: string): string {
  let french = frenchWords(segment);
  if (french === segment) {
    const bare = adjective(segment, 1) ?? COMPLEMENTS[segment];
    if (bare) french = `variante ${bare}`;
  }
  // The database writes a Black move « .. d6 ».
  return frenchSan(french.replace(/\.\. /g, "..."));
}
