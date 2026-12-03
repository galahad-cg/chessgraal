import { ChevronRight, Volume2, VolumeX } from "lucide-react";
import { LANGUAGE_OPTIONS, translate, type Language } from "../i18n";
import { speak, stopSpeaking } from "../lib/speech";
import { CoachAvatarBadge } from "./training/ExerciseFeedback";

/** SVG flags: emoji flags do not display on Windows (two letters instead). */
export function Flag({ language }: { language: Language }) {
  return language === "fr" ? (
    <svg className="language-flag" viewBox="0 0 30 20" aria-hidden="true">
      <rect width="10" height="20" fill="#0055a4" />
      <rect x="10" width="10" height="20" fill="#fff" />
      <rect x="20" width="10" height="20" fill="#ef4135" />
    </svg>
  ) : (
    <svg className="language-flag" viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" strokeWidth="3" />
      <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="13" />
      <path d="M30 0v40M0 20h60" stroke="#c8102e" strokeWidth="8" />
    </svg>
  );
}

/** First-launch screen: written in English (default language), the languages being named in their own with their flag. */
export default function LanguageChoice({ onChoose }: { onChoose: (language: Language) => void }) {
  return (
    <main className="language-choice">
      <div className="language-choice-card" role="dialog" aria-modal="true" aria-labelledby="language-choice-title">
        <header className="language-choice-head">
          <CoachAvatarBadge style="cyber" size={96} />
          <span className="language-choice-brand">Chessgraal</span>
          <h1 id="language-choice-title">{translate("en", "language.chooseTitle")}</h1>
          <span className="language-choice-sub" lang="fr">Choisis ta langue</span>
        </header>
        <div className="language-choice-options">
          {LANGUAGE_OPTIONS.map((option) => (
            <button key={option.value} type="button" className="language-choice-option" lang={option.value} onClick={() => onChoose(option.value)}>
              <Flag language={option.value} />
              <span>{option.label}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
        <p>{translate("en", "language.chooseHint")}</p>
      </div>
    </main>
  );
}

/** Second first-launch screen: does Galahad speak? Chosen right away, so that no voice surprises the user afterwards. */
export function VoiceChoice({ language, onChoose }: { language: Language; onChoose: (voice: boolean) => void }) {
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key);
  const choose = (voice: boolean) => { stopSpeaking(); onChoose(voice); };
  return (
    <main className="language-choice" lang={language}>
      <div className="language-choice-card" role="dialog" aria-modal="true" aria-labelledby="voice-choice-title">
        <header className="language-choice-head">
          <CoachAvatarBadge style="cyber" size={96} />
          <span className="language-choice-brand">Chessgraal</span>
          <h1 id="voice-choice-title">{t("welcome.voiceTitle")}</h1>
        </header>
        <div className="language-choice-options">
          <button type="button" className="language-choice-option" onClick={() => choose(true)}>
            <Volume2 size={24} aria-hidden="true" />
            <span>{t("welcome.voiceOn")}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className="language-choice-option" onClick={() => choose(false)}>
            <VolumeX size={24} aria-hidden="true" />
            <span>{t("welcome.voiceOff")}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className="language-choice-try" onClick={() => speak(t("welcome.voiceSample"))}>{t("welcome.voiceTry")}</button>
        </div>
        <p>{t("welcome.voiceHint")}</p>
      </div>
    </main>
  );
}
