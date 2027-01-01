import "../styles/views/lazy.css";
import { Bell, Download, Grid3x3, MessageCircle, Moon, SlidersHorizontal, Sun, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction, type SyntheticEvent } from "react";
import LicensesNote from "./LicensesNote";
import CloseButton from "./CloseButton";
import { version } from "../../package.json";
import { getDefaultPlayer, getOwnPlayer, setDefaultPlayer } from "../lib/defaultPlayer";
import { SAMPLE_PLAYER } from "../lib/samplePgn";
import { choosePhoneVoice, chosenPhoneVoice, listPhoneVoices, speak, type PhoneVoice } from "../lib/speech";
import ConfirmDialog from "./ConfirmDialog";
import PersistentStorageRow from "./PersistentStorageRow";
import { Capacitor } from "@capacitor/core";
import { downloadBackup, restoreBackup } from "../lib/backup";
import { daysSinceBackup } from "../lib/lastBackup";
import { BOARD_PIECE_THEME_OPTIONS, boardPiecesForTheme, isBoardPieceTheme, type BoardPieceTheme } from "../lib/boardPieces";
import { APP_THEME_OPTIONS, isAppTheme, isLightAppTheme, type ReviewSettings } from "../lib/reviewSettings";
import ChoiceChips from "./ChoiceChips";
import { depthChoices, depthName } from "./depthName";
import { useBackToClose } from "../hooks/useBackToClose";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { canRemindTraining, syncTrainingReminder } from "../lib/trainingReminder";
import { useI18n } from "../hooks/useI18n";
import { isLanguage, LANGUAGE_OPTIONS } from "../i18n";
import { L } from "../lib/hints/core";
import { Flag } from "./LanguageChoice";
import SelectField from "./SelectField";
import { typicalGameMs } from "../lib/analysisSpeed";
import { formatApproxGameDuration } from "../lib/numbers";
import { prefersReducedMotion, useIsMobile } from "../lib/mobile";

/** Expanded group of the settings, remembered from one opening to the next; all closed until one is opened. */
const OPEN_SECTION_KEY = "chessgraal.settingsSection";
const readOpenSection = () => {
  try {
    const id = localStorage.getItem(OPEN_SECTION_KEY);
    if (id === "general" || id === "coach" || id === "board" || (id === "notifications" && canRemindTraining())) return id;
  } catch { /* stockage indisponible */ }
  return "";
};

type SettingsViewProps = {
  depth: number;
  onDepthChange: (depth: number) => void;
  busy: boolean;
  /** Number of imported games, named in the confirmation of the reset. */
  gameCount: number;
  /** An analysis is running: it would write into the data being erased. */
  resetDisabled: boolean;
  /** Erases all the data of this device, once confirmed here. */
  onResetAll: () => void;
  settings: ReviewSettings;
  onSettingsChange: Dispatch<SetStateAction<ReviewSettings>>;
  /** Called when sounds are enabled (test sound) or disabled. */
  onBoardSoundsToggle: (enabled: boolean) => void;
  boardSoundError: string;
  onClose: () => void;
  /** The drawer starts to close (animation in progress), before the final `onClose`. */
  onClosing?: () => void;
  /** Highlights the username field on opening (“Indiquer mon pseudo” link of the library). */
  highlightPlayer?: boolean;
};

/** Preview of a piece set: a white knight and a black knight. */
function PiecePreview({ theme }: { theme: BoardPieceTheme }) {
  const { wN: White, bN: Black } = boardPiecesForTheme(theme);
  return <><span className="piece-preview"><White /></span><span className="piece-preview"><Black /></span></>;
}

/** French voices installed on the phone or the browser; choosing one makes it say a test sentence. */
function PhoneVoicePicker() {
  const { t, language } = useI18n();
  const [voices, setVoices] = useState<PhoneVoice[]>([]);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    let current = true;
    void Promise.all([listPhoneVoices(), chosenPhoneVoice()]).then(([list, name]) => { if (current) { setVoices(list); setChosen(name ?? ""); } });
    return () => { current = false; };
  }, [language]);
  if (voices.length < 2) return null;
  return (
    <label className="review-setting-row review-piece-theme-row review-voice-row">
      <SelectField
        label={t("settings.phoneVoice")}
        value={chosen}
        onChange={(name) => { setChosen(name); choosePhoneVoice(name); speak(t("settings.voiceTest")); }}
        options={voices.map((voice, at) => ({ value: voice.name, label: t("settings.phoneVoiceName", { n: at + 1, name: voice.name.replace(/^(fr|en)-[a-z]{2}-x-/i, "").replace(/-local$/i, "") }) }))}
      />
    </label>
  );
}

const BEST_LINES_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));

export default function SettingsView({
  depth,
  onDepthChange,
  busy,
  gameCount,
  resetDisabled,
  onResetAll,
  settings,
  onSettingsChange,
  onBoardSoundsToggle,
  boardSoundError,
  onClose,
  onClosing,
  highlightPlayer = false,
}: SettingsViewProps) {
  const { t, language, setLanguage } = useI18n();
  // Measured on this device: a depth never used here says so instead of guessing.
  const gameMs = typicalGameMs(depth);
  const gameTime = gameMs === null
    ? L("temps pas encore mesuré", "time not measured yet")
    : L(`${formatApproxGameDuration(gameMs, language)} par partie`, `${formatApproxGameDuration(gameMs, language)} per game`);
  const fileInput = useRef<HTMLInputElement>(null);
  const playerRow = useRef<HTMLLabelElement>(null);
  const [playerGlow, setPlayerGlow] = useState(highlightPlayer);
  const [reminderError, setReminderError] = useState("");
  useEffect(() => {
    if (!highlightPlayer) return;
    playerRow.current?.scrollIntoView?.({ block: "nearest" });
    const timer = window.setTimeout(() => setPlayerGlow(false), 2600);
    return () => window.clearTimeout(timer);
  }, [highlightPlayer]);
  const [player, setPlayer] = useState(getOwnPlayer);
  const [backupMessage, setBackupMessage] = useState("");
  const [lastBackupDays, setLastBackupDays] = useState(() => daysSinceBackup());
  const lastBackupText = lastBackupDays === null ? t("settings.backupNever") : lastBackupDays === 0 ? t("settings.backupToday") : t(lastBackupDays > 1 ? "settings.backupDaysMany" : "settings.backupDaysOne", { days: lastBackupDays });

  const exportData = async () => {
    try {
      await downloadBackup();
      setLastBackupDays(daysSinceBackup());
      setBackupMessage(t(Capacitor.isNativePlatform() ? "settings.backupShared" : "settings.backupDownloaded"));
    } catch {
      setBackupMessage(t("settings.backupCancelled"));
    }
  };

  const [confirmingReset, setConfirmingReset] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<File | null>(null);

  const chooseBackup = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setPendingBackup(file);
  };

  const importData = async (file: File) => {
    setPendingBackup(null);
    try {
      await restoreBackup(await file.text());
      // The React state was built from the old storage: we reload to read everything again.
      window.location.reload();
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : t("settings.restoreFailed"));
    }
  };

  const mobile = useIsMobile();
  const update = (patch: Partial<ReviewSettings>) => onSettingsChange((old) => ({ ...old, ...patch }));

  // The drawer slides to the left before disappearing (see `settings-drawer-out`).
  const [closing, setClosing] = useState(false);
  const [licensesOpen, setLicensesOpen] = useState(false);
  // The “Enter my username” link needs its field in sight, whatever group was left open.
  const [openSection, setOpenSection] = useState(() => (highlightPlayer ? "general" : readOpenSection()));
  const section = (id: string) => ({
    open: openSection === id,
    onToggle: (event: SyntheticEvent<HTMLDetailsElement>) => {
      const details = event.currentTarget;
      // Closing: “all closed” is remembered only if no other group opens at the same time (accordion).
      const next = details.open ? id : details.parentElement?.querySelector("details[open]") ? openSection : "";
      if (next === openSection) return;
      setOpenSection(next);
      try { localStorage.setItem(OPEN_SECTION_KEY, next); } catch { /* optional memory */ }
    },
  });
  const swipe = useRef<{ x: number; y: number; dragging: boolean; dx: number; t: number; v: number } | null>(null);
  const drawer = useRef<HTMLElement>(null);
  useFocusTrap(drawer, true);
  const close = () => {
    const slide = !prefersReducedMotion();
    if (slide) setClosing(true);
    else onClose();
  };
  useBackToClose(close);
  useBackToClose(() => setLicensesOpen(false), licensesOpen);
  const unlockScroll = (view: HTMLElement) => {
    const panel = view.querySelector<HTMLElement>(".game-settings-panel");
    if (panel) panel.style.overflowY = "";
  };
  // Non-passive native listener: once the horizontal drag is engaged, the browser must no longer scroll vertically.
  useEffect(() => {
    const view = drawer.current;
    if (!view) return;
    const block = (event: TouchEvent) => { if (swipe.current?.dragging && event.cancelable) event.preventDefault(); };
    view.addEventListener("touchmove", block, { passive: false });
    return () => view.removeEventListener("touchmove", block);
  }, []);
  // `onClose` changes at every render of the parent: it is read through a ref so that the closing timer is never restarted.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onClosingRef = useRef(onClosing);
  onClosingRef.current = onClosing;
  useEffect(() => {
    if (!closing) return;
    onClosingRef.current?.(); // the Settings tab is deselected as soon as the drawer starts to leave
    const timer = window.setTimeout(() => onCloseRef.current(), 150);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !pendingBackup && !confirmingReset) close(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, pendingBackup, confirmingReset]); // eslint-disable-line react-hooks/exhaustive-deps -- `close` depends only on `onClose`.

  return (
    <>
    <div
      className={`settings-overlay ${closing ? "is-closing" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={t("settings.title")}
      onMouseDown={(event) => { if (!(event.target as HTMLElement).closest(".game-settings-panel")) close(); }}
    >
    <section
      className="game-settings-view"
      ref={drawer}
      onTouchStart={(event) => { const touch = event.touches[0]; swipe.current = { x: touch.clientX, y: touch.clientY, dragging: false, dx: 0, t: event.timeStamp, v: 0 }; }}
      onTouchMove={(event) => {
        const start = swipe.current;
        const view = drawer.current;
        const touch = event.touches[0];
        if (!start || !view || !touch) return;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (!start.dragging) {
          // Horizontal drag to the left: the drawer follows the finger; a vertical scroll cancels the gesture.
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe.current = null; return; }
          if (dx > -10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          start.dragging = true;
          // Gesture locked to horizontal: the content no longer scrolls while the drawer is moved.
          const panel = view.querySelector<HTMLElement>(".game-settings-panel");
          if (panel) panel.style.overflowY = "hidden";
        }
        const next = Math.min(0, dx);
        // Speed of the last movement (px/ms, negative towards the left): a quick flick closes the drawer even if it does not go far.
        const elapsed = event.timeStamp - start.t;
        if (elapsed > 0) start.v = (next - start.dx) / elapsed;
        start.t = event.timeStamp;
        start.dx = next;
        view.style.transition = "none";
        view.style.transform = `translateX(${start.dx}px)`;
        view.style.setProperty("--drag", `${start.dx}px`);
      }}
      onTouchEnd={() => {
        const start = swipe.current;
        const view = drawer.current;
        swipe.current = null;
        if (!start?.dragging || !view) return;
        unlockScroll(view);
        // Far enough (20% of the width) or thrown with a flick: it finishes leaving from where it is.
        if (start.dx < -view.offsetWidth * 0.2 || (start.dx < -24 && start.v < -0.4)) close();
        else {
          view.style.transition = "transform .2s ease-out";
          view.style.transform = "";
          view.style.removeProperty("--drag");
          window.setTimeout(() => { view.style.transition = ""; }, 220);
        }
      }}
      onTouchCancel={() => {
        const view = drawer.current;
        swipe.current = null;
        if (view) { unlockScroll(view); view.style.transition = "transform .2s ease-out"; view.style.transform = ""; view.style.removeProperty("--drag"); }
      }}
    >
      <div className="review-settings-dialog game-settings-panel">
        {licensesOpen ? <LicensesNote onBack={() => setLicensesOpen(false)} onClose={close} closeLabel={t("settings.close")} /> : <>
        <div className="settings-dialog-heading">
          <h2>{t("settings.title")}</h2>
          <CloseButton label={t("settings.close")} onClick={close} />
        </div>
        <div className="settings-grid">
        <details className="settings-column" name="settings-section" {...section("general")}>
        <summary><h3 className="review-eyebrow settings-group-title"><SlidersHorizontal size={18} aria-hidden="true" />{t("settings.general")}</h3></summary>
        <div className="review-setting-row choice-chips-row">
          <span><strong>{t("language.label")}</strong></span>
          <ChoiceChips className="language-chips" label={t("language.label")} value={language} onChange={(value) => { if (isLanguage(value)) setLanguage(value); }} options={LANGUAGE_OPTIONS.map((option) => ({ value: option.value, label: option.label, content: <><Flag language={option.value} /><span lang={option.value}>{option.value.toUpperCase()}</span></> }))} />
        </div>
        <label className={`review-setting-row${playerGlow ? " is-highlighted" : ""}`} ref={playerRow}>
          <span><strong>{t("settings.player")}</strong><small>{t("settings.playerHint")}</small></span>
          <input type="text" value={player} maxLength={40} aria-label={t("settings.player")} placeholder={t("settings.playerPlaceholder")} onChange={(event) => { setPlayer(event.target.value); setDefaultPlayer(event.target.value); }} onBlur={() => { if (player || getDefaultPlayer() !== SAMPLE_PLAYER) setDefaultPlayer(player); setPlayer(getOwnPlayer()); }} />
        </label>
        <div className="review-setting-row choice-chips-row">
          <span><strong>{t("settings.stockfishLines")}</strong><small>{t("settings.stockfishLinesHint")}</small></span>
          <ChoiceChips label={t("settings.stockfishLines")} value={settings.bestLines} options={BEST_LINES_OPTIONS} onChange={(bestLines) => { if (bestLines === 1 || bestLines === 2 || bestLines === 3 || bestLines === 4 || bestLines === 5) update({ bestLines }); }} />
        </div>
        <div className="review-setting-row choice-chips-row">
          <span><strong>{t("settings.depth")}</strong><small>{[depthName(depth), gameTime].filter(Boolean).join(" · ")}</small></span>
          <ChoiceChips label={t("settings.depth")} value={depth} options={depthChoices()} disabled={busy} onChange={onDepthChange} />
        </div>
        <div className="review-setting-row app-theme-row" role="radiogroup" aria-label={t("settings.theme")}>
          <span><strong>{t("settings.theme")}</strong></span>
          {[{ light: true, Icon: Sun, name: t("settings.themeLight") }, { light: false, Icon: Moon, name: t("settings.themeDark") }].map(({ light, Icon, name }) => (
            <div key={name} className="app-theme-group">
              <span className="app-theme-group-label"><Icon size={16} aria-hidden="true" />{name}</span>
              <div className="app-theme-chips">
                {APP_THEME_OPTIONS.filter((option) => isLightAppTheme(option.value) === light).map((option) => (
                  <button key={option.value} type="button" role="radio" aria-checked={settings.appTheme === option.value} className="app-theme-chip" title={t(`appTheme.${option.value}`)}
                    onClick={() => { if (isAppTheme(option.value)) update({ appTheme: option.value }); }}>{option.short === "Sienne" ? L("Sienne", "Sienna") : option.short === "Brocéliande" ? L("Brocéliande", "Broceliande") : option.short}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="review-setting-row">
          <span><strong>{t("settings.backup")}</strong><small>{lastBackupText}</small></span>
          <span>
            <button type="button" className="secondary-button" onClick={exportData}><Download size={16} aria-hidden="true" />{t("settings.backupExport")}</button>{" "}
            <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}><Upload size={16} aria-hidden="true" />{t("settings.backupImport")}</button>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={chooseBackup} />
          </span>
        </div>
        <div className="review-setting-row">
          <span><strong>{t("settings.reset")}</strong><small>{t("settings.resetHint")}</small></span>
          <button type="button" className="danger-button" disabled={resetDisabled} onClick={() => setConfirmingReset(true)}><Trash2 size={16} aria-hidden="true" />{t("settings.resetAction")}</button>
        </div>
        <PersistentStorageRow />
        </details>
        <details className="settings-column" name="settings-section" {...section("coach")}>
        <summary><h3 className="review-eyebrow settings-group-title"><MessageCircle size={18} aria-hidden="true" />Galahad</h3></summary>
        <label className="review-setting-row">
          <span><strong>{t("settings.coachVoice")}</strong><small>{t("settings.coachVoiceHint")}</small></span>
          <input type="checkbox" className="switch" checked={settings.coachVoice} onChange={(event) => update({ coachVoice: event.target.checked })} />
        </label>
        {settings.coachVoice && <PhoneVoicePicker />}
        <label className="review-setting-row">
          <span><strong>{t("settings.opponentMoves")}</strong><small>{t("settings.opponentMovesHint")}</small></span>
          <input type="checkbox" className="switch" checked={settings.opponentMoves} onChange={(event) => update({ opponentMoves: event.target.checked })} />
        </label>
        </details>
        <details className="settings-column" name="settings-section" {...section("board")}>
        <summary><h3 className="review-eyebrow settings-group-title"><Grid3x3 size={18} aria-hidden="true" />{t("settings.board")}</h3></summary>
        <div className="review-setting-row choice-chips-row">
          <span><strong>{t("settings.pieces")}</strong><small>{BOARD_PIECE_THEME_OPTIONS.find((theme) => theme.value === settings.pieceTheme)?.label}</small></span>
          <ChoiceChips className="piece-chips" label={t("settings.pieces")} value={settings.pieceTheme} onChange={(pieceTheme) => { if (isBoardPieceTheme(pieceTheme)) update({ pieceTheme }); }} options={BOARD_PIECE_THEME_OPTIONS.map((theme) => ({ value: theme.value, label: theme.label, content: <PiecePreview theme={theme.value} /> }))} />
        </div>
        <label className="review-setting-row">
          <span><strong>{t("settings.lastMove")}</strong><small>{t("settings.lastMoveHint")}</small></span>
          <input type="checkbox" className="switch" checked={settings.lastMoveHighlight} onChange={(event) => update({ lastMoveHighlight: event.target.checked })} />
        </label>
        <label className="review-setting-row">
          <span><strong>{t("settings.arrows")}</strong><small>{t("settings.arrowsHint")}</small></span>
          <input type="checkbox" className="switch" checked={settings.showArrows} onChange={(event) => update({ showArrows: event.target.checked })} />
        </label>
        <label className="review-setting-row">
          <span><strong>{t("settings.threats")}</strong><small>{t("settings.threatsHint")}</small></span>
          <input type="checkbox" className="switch" checked={settings.showThreats} onChange={(event) => update({ showThreats: event.target.checked })} />
        </label>
        <label className="review-setting-row">
          <span><strong>{t("settings.sounds")}</strong></span>
          <input type="checkbox" className="switch" checked={settings.showBoardSounds} onChange={(event) => { const enabled = event.target.checked; update({ showBoardSounds: enabled }); onBoardSoundsToggle(enabled); }} />
        </label>
        <label className="review-setting-row">
          <span><strong>{t("settings.evalBar")}</strong></span>
          <input type="checkbox" className="switch" checked={settings.showEvalBar} onChange={(event) => update({ showEvalBar: event.target.checked })} />
        </label>
        {mobile && (
          <label className="review-setting-row">
            <span><strong>{t("settings.hideMoves")}</strong><small>{t("settings.hideMovesHint")}</small></span>
            <input type="checkbox" className="switch" checked={settings.hideMoves} onChange={(event) => update({ hideMoves: event.target.checked })} />
          </label>
        )}
        </details>
        {canRemindTraining() && (
          <details className="settings-column" name="settings-section" {...section("notifications")}>
            <summary><h3 className="review-eyebrow settings-group-title"><Bell size={18} aria-hidden="true" />{t("settings.notifications")}</h3></summary>
            <label className="review-setting-row">
              <span><strong>{t("settings.trainingReminder")}</strong><small>{t("settings.trainingReminderHint")}</small></span>
              <input type="checkbox" className="switch" checked={settings.trainingReminder} onChange={(event) => {
                if (!event.target.checked) { setReminderError(""); update({ trainingReminder: false }); return; }
                void syncTrainingReminder(true, settings.trainingReminderTime).then((granted) => {
                  if (granted) { setReminderError(""); update({ trainingReminder: true }); }
                  else setReminderError(t("settings.notificationsDenied"));
                });
              }} />
            </label>
            {settings.trainingReminder && (
              <label className="review-setting-row">
                <span><strong>{t("settings.trainingReminderTime")}</strong><small>{t("settings.trainingReminderTimeHint")}</small></span>
                <input type="time" value={settings.trainingReminderTime} aria-label={t("settings.trainingReminderTimeLabel")} onChange={(event) => { if (event.target.value) update({ trainingReminderTime: event.target.value }); }} />
              </label>
            )}
            {reminderError && <p className="review-sound-error" role="alert">{reminderError}</p>}
          </details>
        )}
        </div>
        {boardSoundError && <p className="review-sound-error" role="alert">{boardSoundError}</p>}
        {backupMessage && <p role="status">{backupMessage}</p>}
        <div className="settings-footer">
          <button type="button" className="settings-licenses-link" onClick={() => setLicensesOpen(true)}>{L("Licences et crédits", "Licences and credits")} ›</button>
          <p className="settings-version">Chessgraal v{version}</p>
        </div>
        </>}
      </div>
    </section>
    </div>
    {pendingBackup && (
      <ConfirmDialog title={t("settings.restoreTitle")} confirmLabel={t("settings.restoreConfirm")} onConfirm={() => void importData(pendingBackup)} onCancel={() => setPendingBackup(null)}>
        <p>{t("settings.restoreBody", { name: pendingBackup.name })}</p>
      </ConfirmDialog>
    )}
    {confirmingReset && (
      <ConfirmDialog title={t("app.resetTitle")} confirmLabel={t("app.resetConfirm")} onConfirm={() => { setConfirmingReset(false); onResetAll(); }} onCancel={() => setConfirmingReset(false)}>
        <p>{t("app.resetIntro")}</p>
        <ul>
          <li>{t("app.resetLibrary", { count: gameCount })}</li>
          <li>{t("app.resetHistory")}</li>
          <li>{t("app.resetProgress")}</li>
          <li>{t("app.resetSaved")}</li>
        </ul>
        <p><strong>{t("app.resetWarning")}</strong>{t("app.resetWarningRest")}</p>
      </ConfirmDialog>
    )}
    </>
  );
}
