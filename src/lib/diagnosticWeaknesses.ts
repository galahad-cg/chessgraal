/** Weakness categories: labels, practical rules and whether a move belongs to a category. */
import { localizedFields } from "../i18n/labels";
import { ADVANTAGE_AFTER, ADVANTAGE_BEFORE, type PlayerGameSample, type PlayerMove, type WeaknessId } from "./diagnosticTypes";
import { hasMotif, isError, moverExpectedAfter, moverExpectedBefore } from "./diagnosticMoves";

/* ------------------------------------------------------------------ weakness categories */

type WeaknessMeta = {
  tier: 0 | 1 | 3;
  tierLabel: string;
  title: string;
  /** Short label for the training plan. */
  planLabel: string;
  rule: string;
  /** Varied tips, recalled by the coach when the user often goes wrong on this theme. */
  tips: string[];
  drill: string;
};

const WEAKNESS_TEXTS: Record<WeaknessId, WeaknessMeta> = {
  safety: {
    tier: 0,
    tierLabel: "P0 · Sécurité tactique",
    title: "Gaffes et pièces laissées en prise",
    planLabel: "gaffes et pièces en prise",
    rule: "Avant de jouer : quelles pièces sont attaquées ou non défendues, après mon coup ? Quelle est la meilleure réponse adverse (échec, capture, menace) ?",
    tips: ["Avant de valider, passe en revue tes pièces non défendues : laquelle l’adversaire peut-il prendre gratuitement ?", "Cherche d’abord la réponse la plus agressive de l’adversaire : échec, capture, puis menace.", "Après ton coup, demande-toi ce que la pièce que tu viens de déplacer ne défend plus.", "Une pièce attaquée sans défenseur est une gaffe en attente : compte attaquants et défenseurs avant de jouer."],
    drill: "Rejoue tes gaffes depuis la file d'entraînement, en commençant par les plus lourdes.",
  },
  "missed-mate": {
    tier: 0,
    tierLabel: "P0 · Sécurité tactique",
    title: "Mats en un coup manqués",
    planLabel: "mats en un coup manqués",
    rule: "À chaque coup, regarde d'abord tous les échecs possibles : si l'un d'eux ne laisse au roi adverse aucune case ni défense, c'est un mat.",
    tips: ["Regarde dans cet ordre : échecs, captures, menaces. Le mat se cache souvent dans un échec.", "Pour un mat, compte les cases de fuite du roi adverse et vérifie qu’aucune pièce ne peut prendre ou s’interposer.", "Quand le roi adverse est près du bord, cherche les échecs de dame ou de tour qui coupent toutes les cases de fuite.", "Avant de jouer un coup « tranquille », vérifie qu’un échec ne gagnait pas tout de suite."],
    drill: "Rejoue les positions de mat manqué (« Mat en un manqué » dans la file), puis cherche les échecs dans tes prochaines parties.",
  },
  calculation: {
    tier: 1,
    tierLabel: "P1 · Calcul des variantes",
    title: "Erreurs franches hors gaffes",
    planLabel: "erreurs franches",
    rule: "Compare au moins deux coups candidats et vérifie la réponse adverse forcée (échecs, captures, menaces) avant de jouer. La cause exacte reste à confirmer en rejouant la position.",
    tips: ["Choisis deux coups candidats et pour chacun, vérifie la meilleure réponse adverse avant de décider.", "Quand un coup te plaît trop vite, cherche pourquoi il pourrait être mauvais : c’est souvent là que se cache l’erreur.", "Calcule les séquences forcées (échecs, captures) jusqu’au bout avant de t’engager.", "Si deux coups te semblent équivalents, joue celui qui laisse le moins de contre-jeu à l’adversaire."],
    drill: "Rejoue ces positions en annonçant ton coup candidat et la réponse adverse avant de valider.",
  },
  conversion: {
    tier: 1,
    tierLabel: "P1 · Calcul des variantes",
    title: "Avantage gâché",
    planLabel: "avantages gâchés",
    rule: "Quand tu es nettement mieux : vérifie d'abord les contre-chances adverses (échecs, captures, menaces) et préfère le coup le plus sûr au plus spectaculaire.",
    tips: ["Quand tu es mieux, échange les pièces actives de l’adversaire plutôt que de chercher le coup spectaculaire.", "Avant de pousser ton attaque, vérifie les contre-échecs possibles de l’adversaire.", "Un avantage se convertit en simplifiant : privilégie les coups qui réduisent le jeu adverse.", "Demande-toi ce que l’adversaire voudrait jouer s’il avait le trait, et empêche-le."],
    drill: "Rejoue ces positions en cherchant le coup qui garde l'avantage sans rien offrir.",
  },
  opening: {
    tier: 3,
    tierLabel: "P3 · Principes et développement",
    title: "Erreurs dans l'ouverture",
    planLabel: "erreurs d'ouverture",
    rule: "Développe cavaliers et fous, contrôle le centre, roque tôt, et ne rejoue pas la même pièce sans raison tactique.",
    tips: ["Sors tes pièces mineures avant de lancer la dame, et ne bouge pas deux fois la même sans raison.", "Roque avant que l’ouverture ne s’ouvre : un roi au centre est une cible.", "Occupe ou contrôle le centre avec des pions et des pièces avant de chercher des attaques sur les ailes.", "Ne prends pas un pion en gaspillant du temps si cela retarde ton développement."],
    drill: "Rejoue ces positions en nommant le principe d'ouverture que le coup moteur respecte.",
  },
  endgame: {
    tier: 3,
    tierLabel: "P3 · Principes et développement",
    title: "Erreurs en finale",
    planLabel: "erreurs de finale",
    rule: "En finale, active ton roi, pousse tes pions passés et compte les coups d'une course de pions case par case.",
    tips: ["Sans dames, ton roi peut s’avancer : il aide tes pions. Vérifie d’abord qu’il ne risque aucun échec.", "Dans une course de pions, compte les cases : le pion qui promeut le premier gagne, sauf s’il donne échec.", "La tour est plus forte derrière un pion passé, le sien comme celui de l’adversaire.", "Avant de simplifier, vérifie que la finale obtenue est bien gagnée : compte les coups d’avance."],
    drill: "Rejoue ces positions de finale et compte les coups avant de décider.",
  },
};

/** The texts are read in the active language at each access. */
export const WEAKNESS_META = Object.fromEntries(
  Object.entries(WEAKNESS_TEXTS).map(([id, meta]) => [id, localizedFields(meta, ["tierLabel", "title", "planLabel", "rule", "tips", "drill"])]),
) as Record<WeaknessId, WeaknessMeta>;

export const WEAKNESS_ORDER: WeaknessId[] = ["safety", "missed-mate", "calculation", "conversion", "opening", "endgame"];
const WEAKNESS_IDS = new Set<string>(WEAKNESS_ORDER);

export function isWeaknessId(value: unknown): value is WeaknessId {
  return typeof value === "string" && WEAKNESS_IDS.has(value);
}

/** Does the move belong to the category? (a single mistake may fall under several categories). */
export function matchesWeakness(id: WeaknessId, playerMove: PlayerMove): boolean {
  const { move, phase } = playerMove;
  const hanging = hasMotif(move, "hanging-piece");
  const missedMate = hasMotif(move, "missed-mate");
  switch (id) {
    case "safety":
      // A missed mate has its own category; a piece « en prise » counts only if the move really cost something.
      return !missedMate && (move.classification === "blunder" || (isError(move) && hanging));
    case "missed-mate":
      return missedMate;
    case "calculation":
      return !missedMate && move.classification === "mistake" && !hanging;
    case "conversion":
      return moverExpectedBefore(move) >= ADVANTAGE_BEFORE && moverExpectedAfter(move) <= ADVANTAGE_AFTER;
    case "opening":
      return phase === "opening" && isError(move);
    case "endgame":
      return phase === "endgame" && isError(move);
  }
}

/** All the weakness categories a move belongs to, in the diagnosis' priority order. */
export function weaknessIdsOf(playerMove: PlayerMove): WeaknessId[] {
  return WEAKNESS_ORDER.filter((id) => matchesWeakness(id, playerMove));
}

/** Number of occurrences of a category in a game. */
export function countWeakness(id: WeaknessId, sample: PlayerGameSample): number {
  return sample.moves.filter((playerMove) => matchesWeakness(id, playerMove)).length;
}
