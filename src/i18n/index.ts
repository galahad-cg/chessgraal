import { en } from "./en";
import { fr, type MessageKey } from "./fr";

export type { MessageKey };
export type Language = "en" | "fr";

/** English by default (devices with no saved choice, tests excepted: they set French in `setupTests`). */
export const DEFAULT_LANGUAGE: Language = "en";
/** Language choice key, specific to the device (deliberately outside the JSON backup). */
export const LANGUAGE_KEY = "chessgraal-language-v1";
/** Names written in their own language, so that everyone finds theirs. */
export const LANGUAGE_OPTIONS: readonly { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
];

const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { en, fr };

export const isLanguage = (value: unknown): value is Language => value === "en" || value === "fr";

/** Saved language, or `null` until the user has chosen (first launch). */
export function loadStoredLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** First supported language among the browser's preferences (`fr-CA` → `fr`), or `null` when none matches. */
export function detectBrowserLanguage(): Language | null {
  const preferred = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split("-")[0];
    if (isLanguage(base)) return base;
  }
  return null;
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Optional local preference.
  }
}

export type MessageParams = Record<string, string | number>;

/** Text of a key in a language, `{nom}` replaced by the parameters; a missing key falls back to French and then to the key. */
export function translate(language: Language, key: MessageKey, params?: MessageParams): string {
  const template = DICTIONARIES[language][key] ?? fr[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Active language outside React (`<html lang>`, `lib/` code): updated by `LanguageProvider`. */
let activeLanguage: Language = loadStoredLanguage() ?? DEFAULT_LANGUAGE;
export const getActiveLanguage = (): Language => activeLanguage;
export function setActiveLanguage(language: Language): void {
  activeLanguage = language;
}
/** `translate` in the active language, for code that is not a component. */
export const tr = (key: MessageKey, params?: MessageParams): string => translate(activeLanguage, key, params);

/** Language tag for `toLocaleString` / `toLocaleDateString`. */
export const localeTag = (): string => (activeLanguage === "fr" ? "fr-FR" : "en-GB");
/** Number with `digits` decimals and the active language's separator (comma in French). */
export function formatNumber(value: number, digits = 1): string {
  const text = value.toFixed(digits);
  return activeLanguage === "fr" ? text.replace(".", ",") : text;
}
/** Short date (« 12 nov. » / « 12 Nov »), empty string without a timestamp. */
// One formatter per language: `toLocaleDateString` with options creates a new one at each call (costly on a 100-game curve).
const shortDateFormats = new Map<string, Intl.DateTimeFormat>();
export function shortDate(timestamp: number): string {
  if (!timestamp) return "";
  const tag = localeTag();
  let format = shortDateFormats.get(tag);
  if (!format) shortDateFormats.set(tag, (format = new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" })));
  return format.format(new Date(timestamp));
}

/** Runs `fn` in a given language, then restores the active language (for a text saved in a fixed language, like the motifs of an analysis). */
export function inLanguage<T>(language: Language, fn: () => T): T {
  const previous = activeLanguage;
  activeLanguage = language;
  try {
    return fn();
  } finally {
    activeLanguage = previous;
  }
}
