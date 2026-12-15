export const DAY_MS = 24 * 60 * 60 * 1000;

/** Rounding to one decimal. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Arithmetic mean; 0 for an empty list. */
export function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

/**
 * A whole count for a tight spot (a stat card, a button): grouped digits up to 9 999 ("1 240"),
 * then thousands ("52 k"), so that 100 000 games still fit in a 320 px card.
 */
export function formatCount(value: number, language: string): string {
  if (value >= 10000) return `${Math.round(value / 1000)} k`;
  return new Intl.NumberFormat(language === 'fr' ? 'fr-FR' : 'en-US').format(value);
}
