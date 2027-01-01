const normalizeName = (name: string): string => name.trim().toLocaleLowerCase();

/**
 * Side of `player` in a game, from the PGN names: the whole name, whatever its case. “Max” is not “Maxime75”, whose games and
 * mistakes would otherwise pass for the user's. Null when the player is in neither seat: the colour is never guessed.
 */
export function playerSide(white: string, black: string, player: string): "w" | "b" | null {
  const target = normalizeName(player);
  if (!target) return null;
  return normalizeName(white) === target ? "w" : normalizeName(black) === target ? "b" : null;
}
