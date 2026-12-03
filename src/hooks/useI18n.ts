import { createContext, useContext } from "react";
import { getActiveLanguage, translate, type Language, type MessageKey, type MessageParams } from "../i18n";

export type I18n = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey, params?: MessageParams) => string;
};

export const I18nContext = createContext<I18n | null>(null);

/** Without a provider (component rendered alone, tests), we read the active language without being able to change it. */
export function useI18n(): I18n {
  const context = useContext(I18nContext);
  if (context) return context;
  const language = getActiveLanguage();
  return { language, setLanguage: () => undefined, t: (key, params) => translate(language, key, params) };
}
