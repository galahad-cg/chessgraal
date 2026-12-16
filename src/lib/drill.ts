/**
 * “My favourites”: a series drawn from the favourite openings and traps, without saying what is being played. The opponent
 * follows an opening's theory, or makes the mistake that opens a trap, or parries it. Pure logic.
 */
import { favoriteId, type Favorites, type OpeningFavorite } from "./favorites";
import { VARY_CHANCE, buildTree, variedLines, nodeAt, replyChoices, studyStatus, treeFor, variedTree, type BookFamily, type BookLine, type BookNode, type OpeningStudy } from "./openingBook";
import { TRAPS, paradeLine, variantLine, type Trap, type TrapParade, type TrapProgress } from "./traps";

export const DRILL_ROUNDS = 5;
/** An opening round stops after the 8th move. */
export const DRILL_MAX_PLIES = 16;
/** The opponent keeps to the most followed replies: a family also holds rare lines. */
const MAIN_REPLIES = 3;
const PARADE_CHANCE = 0.25;
/** An item that is new, failed or due comes back this much more often than a known one. */
const WEAK_WEIGHT = 3;

export type Color = "w" | "b";
type Rng = () => number;
type Base = { id: string; color: Color; tree: BookNode; weight: number };
export type OpeningItem = Base & { kind: "opening"; favorite: OpeningFavorite };
export type TrapItem = Base & { kind: "trap"; trap: Trap };
export type DrillItem = OpeningItem | TrapItem;
/** A trap round follows one line, drawn in advance; `parade`: the opponent's reply that avoids the trap in that line. */
export type DrillRound = { item: DrillItem; line: string[] | null; parade: TrapParade | null; /** The opponent varies his play this round: another opening's tree replaces the item's. */ alt?: BookNode | null };

/** The tree an opening round follows. */
export const roundTree = (round: DrillRound): BookNode => round.alt ?? round.item.tree;

/** With the opponent set to vary his play, about one opening round in two turns to another defence (or first move): the round carries that opening's tree. */
export function varyRound(round: DrillRound, families: readonly BookFamily[], rng: Rng = Math.random, chance = VARY_CHANCE): DrillRound {
  if (round.item.kind !== "opening" || rng() >= chance) return round;
  const { favorite } = round.item;
  const family = families.find((candidate) => candidate.id === favorite.family);
  if (!family || family.collection) return round;
  const alt = variedTree(families.filter((candidate) => !candidate.collection).flatMap((candidate) => candidate.lines), favoriteLines(favorite, family), round.item.color);
  return alt ? { ...round, alt } : round;
}

type TrapLine = { line: string[]; parade: TrapParade | null };
const trapLines = (trap: Trap): TrapLine[] => [
  { line: trap.moves, parade: null },
  ...(trap.variants ?? []).map((variant) => ({ line: variantLine(trap, variant), parade: null })),
  ...(trap.parades ?? []).map((parade) => ({ line: paradeLine(trap, parade), parade })),
];
const startsWith = (line: readonly string[], sans: readonly string[]) => sans.every((san, ply) => line[ply] === san);
const pick = <T,>(list: readonly T[], weightOf: (entry: T) => number, rng: Rng): T => {
  let roll = rng() * list.reduce((sum, entry) => sum + weightOf(entry), 0);
  for (const entry of list) {
    roll -= weightOf(entry);
    if (roll < 0) return entry;
  }
  return list[list.length - 1];
};

/** Shortest stretch of a trap's line that the opening must share with it. */
const LINK_PLIES = 5;

/** The trap is set from this opening: the book follows its line up to the opponent's mistake, or at least for its first moves (the book is shorter than some traps). */
function belongsTo(trap: Trap, tree: BookNode): boolean {
  let shared = 0;
  while (shared < trap.moves.length && nodeAt(tree, trap.moves.slice(0, shared + 1))) shared += 1;
  return shared >= Math.min(trap.mistakePly, LINK_PLIES);
}

/** The lines of a favourite opening: its variation when it names one, else the whole family. */
export const favoriteLines = (favorite: OpeningFavorite, family: BookFamily) =>
  favorite.variation === null ? family.lines : family.variations.find((variation) => variation.id === favorite.variation)?.lines ?? family.lines;

/** The traps set from these lines (for either side), to offer as favourites next to the opening. */
export function linkedTraps(lines: readonly BookLine[]): Trap[] {
  const tree = buildTree(lines);
  return TRAPS.filter((trap) => belongsTo(trap, tree));
}

/** The traps worth knowing from these lines: with the opponent varying his play, also those of the openings he can turn to (for either colour you train it with). */
export function reachableTraps(lines: readonly BookLine[], all: readonly BookLine[], vary: boolean): Trap[] {
  if (!vary) return linkedTraps(lines);
  const ids = new Set([...linkedTraps(lines), ...linkedTraps(variedLines(all, lines, "w")), ...linkedTraps(variedLines(all, lines, "b"))].map((trap) => trap.id));
  return TRAPS.filter((trap) => ids.has(trap.id));
}

/**
 * The colours a series trains a favourite opening on. With Black the opponent makes the first move, so an opening kept as
 * White is worth facing too. With White the first move is the user's and nothing says what is being played: an opening
 * kept as Black would be turned into a White favourite by that move.
 */
const favoriteColors = (favorite: OpeningFavorite): readonly Color[] => (favorite.color === "w" ? ["w", "b"] : ["b"]);

/** The favourites as playable items; an opening unknown to the book or a trap that no longer exists is skipped. */
export function drillItems(favorites: Favorites, families: readonly BookFamily[], study: OpeningStudy, progress: TrapProgress, now: number): DrillItem[] {
  const seen = new Set<string>();
  const openings = favorites.openings.flatMap((favorite): DrillItem[] => {
    const family = families.find((candidate) => candidate.id === favorite.family);
    if (!family) return [];
    const tree = treeFor(family, favoriteLines(favorite, family));
    return (family.collection ? ["w"] as const : favoriteColors(favorite)).flatMap((color): DrillItem[] => {
      const own: OpeningFavorite = { ...favorite, color };
      const id = favoriteId(own);
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ kind: "opening", id, color, favorite: own, tree, weight: studyStatus(study, id, now) === "solid" ? 1 : WEAK_WEIGHT }];
    });
  });
  // For the same reason, a trap set as White stays out when it does not start like any White favourite (the traps' own series plays it).
  const whiteStarts = new Set(openings.filter((item) => item.color === "w").flatMap((item) => item.tree.children.map((child) => child.san)));
  const traps = TRAPS.filter((trap) => favorites.traps.includes(trap.id) && (trap.side === "b" || !whiteStarts.size || whiteStarts.has(trap.moves[0])))
    .map((trap) => trapItem(trap, progress));
  return [...openings, ...traps];
}

/** The trap was played flawlessly last time (or at least once, for older entries). */
const trapKnown = (trap: Trap, progress: TrapProgress): boolean => {
  const entry = progress[trap.id];
  return Boolean(entry && (entry.lastClean ?? entry.clean > 0));
};

const trapItem = (trap: Trap, progress: TrapProgress, boost = 1): TrapItem => {
  const known = trapKnown(trap, progress);
  const tree = buildTree(trapLines(trap).map(({ line }) => ({ eco: "", name: trap.id, moves: line })));
  return { kind: "trap", id: trap.id, color: trap.side, trap, tree, weight: (known ? 1 : WEAK_WEIGHT) * boost };
};

/** Weight of a hearted trap in the mixed series of traps, relative to the others. */
const HEARTED_BOOST = 3;

/** The mixed series of traps: every trap, either side, the hearted ones and those not yet mastered coming up more often. */
export function trapDrillItems(favorites: Favorites, progress: TrapProgress): TrapItem[] {
  return TRAPS.map((trap) => trapItem(trap, progress, favorites.traps.includes(trap.id) ? HEARTED_BOOST : 1));
}

/** How many favourites are worth a review: an opening (either side) that is new or due, a trap not yet played flawlessly. Needs no opening book. */
export function favoritesToReview(favorites: Favorites, study: OpeningStudy, progress: TrapProgress, now: number): number {
  const openings = favorites.openings.filter((favorite) => openingToReview(favorite, study, now)).length;
  const traps = TRAPS.filter((trap) => favorites.traps.includes(trap.id) && trapToReview(trap, progress)).length;
  return openings + traps;
}

/** A favourite opening is worth a review when it is new or due on a colour the series trains it on. */
export const openingToReview = (favorite: OpeningFavorite, study: OpeningStudy, now: number): boolean =>
  favoriteColors(favorite).some((color) => studyStatus(study, favoriteId({ ...favorite, color }), now) !== "solid");

/** A trap is worth a review until it has been played flawlessly. */
export const trapToReview = (trap: Trap, progress: TrapProgress): boolean => !trapKnown(trap, progress);

/** What the series is made of: how many items for each colour. */
export function drillSummary(items: readonly DrillItem[]): { white: number; black: number } {
  return { white: items.filter((item) => item.color === "w").length, black: items.filter((item) => item.color === "b").length };
}

/** The families kept as White that the series also plays against, with Black (see `favoriteColors`). */
export function facedWithBlack(items: readonly DrillItem[], favorites: Favorites): string[] {
  const kept = new Set(favorites.openings.map(favoriteId));
  return [...new Set(items.flatMap((item) => (item.kind === "opening" && item.color === "b" && !kept.has(item.id) ? [item.favorite.family] : [])))];
}

/** A round on `item` that goes on from the moves already played (`sans`). */
export function startRound(item: DrillItem, rng: Rng = Math.random, sans: readonly string[] = []): DrillRound {
  if (item.kind === "opening") return { item, line: null, parade: null };
  const open = trapLines(item.trap).filter(({ line }) => startsWith(line, sans));
  const parried = open.filter((entry) => entry.parade);
  const sprung = open.filter((entry) => !entry.parade);
  const list = parried.length && (!sprung.length || rng() < PARADE_CHANCE) ? parried : sprung;
  const chosen = pick(list.length ? list : trapLines(item.trap), () => 1, rng);
  return { item, line: chosen.line, parade: chosen.parade };
}

/**
 * Next round: the colour is drawn first, evenly among those the favourites cover, then an item of that colour by weight;
 * not the same item twice in a row when there are others.
 */
export function drawRound(items: readonly DrillItem[], previousId: string | null, rng: Rng = Math.random): DrillRound {
  const others = items.filter((item) => item.id !== previousId);
  const pool = others.length ? others : items;
  const colors = [...new Set(pool.map((item) => item.color))];
  const color = colors[Math.min(colors.length - 1, Math.floor(rng() * colors.length))];
  return startRound(pick(pool.filter((item) => item.color === color), (item) => item.weight, rng), rng);
}

/** The trap has been sprung: only its own move wins from here. */
export const isSprung =(round: DrillRound, sans: readonly string[]) =>
  round.item.kind === "trap" && !round.parade && sans.length > round.item.trap.mistakePly && startsWith(round.line!, sans);

/** The round's own next move, or null when the round is over. */
function roundMove(round: DrillRound, sans: readonly string[]): string | null {
  if (round.line) return round.line[sans.length] ?? null;
  return nodeAt(roundTree(round), sans)?.children[0]?.san ?? null;
}

/**
 * The user's right moves here, the round's own first: those of any favourite of the same side that reaches this
 * position, so that another favourite opening is never counted as a mistake. Once a trap is sprung, its move only.
 */
export function acceptedMoves(items: readonly DrillItem[], round: DrillRound, sans: readonly string[]): string[] {
  const own = roundMove(round, sans);
  if (isSprung(round, sans)) return own ? [own] : [];
  const all = [...(round.alt ? [round.alt] : []), ...items.filter((item) => item.color === round.item.color).map((item) => item.tree)].flatMap((tree) => nodeAt(tree, sans)?.children.map((child) => child.san) ?? []);
  return [...new Set([...(own ? [own] : []), ...all])];
}

/** After the user's move (last of `sans`): the round goes on, or moves to the favourite that move belongs to. */
export function retarget(items: readonly DrillItem[], round: DrillRound, sans: readonly string[], rng: Rng = Math.random): DrillRound {
  if (round.line ? startsWith(round.line, sans) && sans.length <= round.line.length : nodeAt(roundTree(round), sans)) return round;
  const candidates = items.filter((item) => item.color === round.item.color && nodeAt(item.tree, sans));
  return candidates.length ? startRound(pick(candidates, (item) => item.weight, rng), rng, sans) : round;
}

/** `avoid`: the reply of the previous round, not drawn again where the replies are drawn evenly (the collection of defences to 1.e4). */
export function opponentMove(round: DrillRound, sans: readonly string[], rng: Rng = Math.random, avoid: string | null = null): string | null {
  if (round.line) return round.line[sans.length] ?? null;
  const node = nodeAt(roundTree(round), sans);
  const replies = node ? replyChoices(node, MAIN_REPLIES, avoid) : [];
  return replies.length ? pick(replies, (child) => (node?.uniform ? 1 : child.weight), rng).san : null;
}

export function roundOver(round: DrillRound, sans: readonly string[]): boolean {
  if (round.line) return sans.length >= round.line.length;
  return sans.length >= DRILL_MAX_PLIES || !nodeAt(roundTree(round), sans)?.children.length;
}
