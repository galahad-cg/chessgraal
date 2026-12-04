import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, loadStoredLanguage, saveLanguage, setActiveLanguage, translate, type Language } from "../i18n";
import { I18nContext, type I18n } from "../hooks/useI18n";
import { loadReviewSettings, saveReviewSettings } from "../lib/reviewSettings";
import LanguageChoice from "./LanguageChoice";

/**
 * Provides the language to the whole application and updates `<html lang>`.
 * As long as no language is saved (first launch, including for data from before the translation), the language choice replaces the application.
 * Galahad's voice is not asked: it starts off and is switched on in Settings. Nothing is saved before the choice: an interrupted welcome starts over.
 */
export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Language | null>(loadStoredLanguage);
  // The static French page (/fr/, the one French searches land on) already is the language choice: no need to ask it again.
  const fromFrenchPage = stored === null && location.pathname.startsWith("/fr");
  const language = stored ?? (fromFrenchPage ? "fr" : DEFAULT_LANGUAGE);
  setActiveLanguage(language);

  useEffect(() => { document.documentElement.lang = language; }, [language]);

  const setLanguage = useCallback((next: Language) => { saveLanguage(next); setStored(next); }, []);
  const finish = useCallback((next: Language) => {
    saveReviewSettings({ ...loadReviewSettings(), coachVoice: false });
    setLanguage(next);
  }, [setLanguage]);
  useEffect(() => { if (fromFrenchPage) finish("fr"); }, [fromFrenchPage, finish]);
  const value = useMemo<I18n>(() => ({ language, setLanguage, t: (key, params) => translate(language, key, params) }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{stored !== null ? children : fromFrenchPage ? null : <LanguageChoice onChoose={finish} />}</I18nContext.Provider>;
}
