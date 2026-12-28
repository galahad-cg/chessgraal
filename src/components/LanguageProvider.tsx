import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, detectBrowserLanguage, loadStoredLanguage, saveLanguage, setActiveLanguage, translate, type Language } from "../i18n";
import { I18nContext, type I18n } from "../hooks/useI18n";
import { loadReviewSettings, saveReviewSettings } from "../lib/reviewSettings";
import LanguageChoice from "./LanguageChoice";

/**
 * Provides the language to the whole application and updates `<html lang>`, the tab title and the address.
 * As long as no language is saved (first launch, including for data from before the translation), the browser's language is applied
 * when supported; otherwise the language choice replaces the application.
 * Galahad's voice is not asked: it starts off and is switched on in Settings. Nothing is saved before the choice: an interrupted welcome starts over.
 */
export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Language | null>(loadStoredLanguage);
  // Nothing to ask when the language is known: the static French page (/fr/, where French searches land) or a supported browser language.
  // The choice screen only remains for browsers in another language; Settings changes it afterwards.
  const auto: Language | null = stored !== null ? null : location.pathname.startsWith("/fr") ? "fr" : detectBrowserLanguage();
  const language = stored ?? auto ?? DEFAULT_LANGUAGE;
  setActiveLanguage(language);

  // Before every passive effect, so that a screen's own title (set by the app) wins over this one, on load and on a language change.
  // The choice made in the app wins over the address: /fr/ read in English gets the English title.
  useLayoutEffect(() => { document.title = translate(language, "app.tabTitle"); }, [language]);

  useEffect(() => {
    document.documentElement.lang = language;
    if (language === "fr") return;
    // /fr/ announces French: in English the address becomes the root, without reloading and on the same screen.
    // Also on going back, which can reach an entry written before the language changed.
    const leaveFrenchAddress = () => {
      if (/^\/fr(\/|$)/.test(location.pathname)) history.replaceState(history.state, "", `/${location.search}${location.hash}`);
    };
    leaveFrenchAddress();
    window.addEventListener("popstate", leaveFrenchAddress);
    return () => window.removeEventListener("popstate", leaveFrenchAddress);
  }, [language]);

  const setLanguage = useCallback((next: Language) => { saveLanguage(next); setStored(next); }, []);
  const finish = useCallback((next: Language) => {
    saveReviewSettings({ ...loadReviewSettings(), coachVoice: false });
    setLanguage(next);
  }, [setLanguage]);
  useEffect(() => { if (auto) finish(auto); }, [auto, finish]);
  const value = useMemo<I18n>(() => ({ language, setLanguage, t: (key, params) => translate(language, key, params) }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{stored !== null ? children : auto ? null : <LanguageChoice onChoose={finish} />}</I18nContext.Provider>;
}
