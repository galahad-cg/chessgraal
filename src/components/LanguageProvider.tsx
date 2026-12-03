import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, loadStoredLanguage, saveLanguage, setActiveLanguage, translate, type Language } from "../i18n";
import { I18nContext, type I18n } from "../hooks/useI18n";
import { loadReviewSettings, saveReviewSettings } from "../lib/reviewSettings";
import { voiceAvailable } from "../lib/speech";
import LanguageChoice, { VoiceChoice } from "./LanguageChoice";

/**
 * Provides the language to the whole application and updates `<html lang>`.
 * As long as no language is saved (first launch, including for data from before the translation), the welcome replaces the application:
 * the language, then (if the device can speak) Galahad's voice. Nothing is saved before the end: an interrupted welcome starts over.
 */
export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Language | null>(loadStoredLanguage);
  // The static French page (/fr/, the one French searches land on) already is the language choice: no need to ask it again.
  const [draft, setDraft] = useState<Language | null>(() => (loadStoredLanguage() === null && location.pathname.startsWith("/fr") ? "fr" : null));
  const language = stored ?? draft ?? DEFAULT_LANGUAGE;
  setActiveLanguage(language);

  useEffect(() => { document.documentElement.lang = language; }, [language]);

  const setLanguage = useCallback((next: Language) => { saveLanguage(next); setStored(next); }, []);
  const finish = useCallback((next: Language, voice?: boolean) => {
    if (voice !== undefined) saveReviewSettings({ ...loadReviewSettings(), coachVoice: voice });
    setLanguage(next);
  }, [setLanguage]);
  // No voice on this device: nothing left to ask after the language.
  useEffect(() => { if (stored === null && draft !== null && !voiceAvailable()) finish(draft); }, [stored, draft, finish]);
  const chooseLanguage = (next: Language) => { if (voiceAvailable()) setDraft(next); else finish(next); };
  const value = useMemo<I18n>(() => ({ language, setLanguage, t: (key, params) => translate(language, key, params) }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{stored !== null ? children : draft ? <VoiceChoice language={draft} onChoose={(voice) => finish(draft, voice)} /> : <LanguageChoice onChoose={chooseLanguage} />}</I18nContext.Provider>;
}
