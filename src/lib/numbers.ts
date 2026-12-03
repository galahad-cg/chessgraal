export const DAY_MS = 24 * 60 * 60 * 1000;

/** Rounding to one decimal. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Arithmetic mean; 0 for an empty list. */
export function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}
