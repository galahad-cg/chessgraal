export const DAY_MS = 24 * 60 * 60 * 1000;

/** “about 25 min”, “about 1 h 20”: rounded on purpose, since it is an estimate. */
export function formatApproxDuration(ms: number, language: string): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  const about = language === 'fr' ? 'environ' : 'about';
  if (minutes < 60) return `${about} ${minutes} min`;
  const rounded = minutes < 180 ? Math.round(minutes / 5) * 5 : Math.round(minutes / 30) * 30;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return `${about} ${rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`}`;
}

/** Same for a single game, where seconds matter: “about 6 s”, “about 35 s”, “about 1 min 20”. */
export function formatApproxGameDuration(ms: number, language: string): string {
  const about = language === 'fr' ? 'environ' : 'about';
  const seconds = Math.max(1, Math.round(ms / 1000));
  const rounded = seconds < 20 ? seconds : seconds < 60 ? Math.round(seconds / 5) * 5 : Math.round(seconds / 10) * 10;
  if (rounded < 60) return `${about} ${rounded} s`;
  if (rounded >= 300) return formatApproxDuration(ms, language);
  const rest = rounded % 60;
  return `${about} ${Math.floor(rounded / 60)} min${rest ? ` ${rest}` : ''}`;
}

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
 * then thousands ("52 k") and millions ("1.2 M", decimal point in both languages), so that 100 000 games
 * or a million still fit in a 320 px card.
 */
export function formatCount(value: number, language: string): string {
  if (value >= 999500) {
    const millions = value / 1e6;
    return `${millions < 10 ? Number(millions.toFixed(1)) : Math.round(millions)}\u202FM`;
  }
  if (value >= 10000) return `${Math.round(value / 1000)}\u202Fk`;
  return new Intl.NumberFormat(language === 'fr' ? 'fr-FR' : 'en-US').format(value);
}
