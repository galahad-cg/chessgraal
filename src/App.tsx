import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { lazyPreloaded } from "./lib/lazyPreloaded";
import { prefetchEngine } from "./lib/enginePrefetch";
import { TrainingSkeleton } from "./components/TrainingSkeleton";
import { ReviewSkeleton } from "./components/ReviewSkeleton";
import { PositionSkeleton } from "./components/PositionSkeleton";
import { useIsMobile } from "./lib/mobile";
import { openPositionSession } from "./lib/positionSession";
import type { ReviewResult } from "./lib/types";
import { SAMPLE_PGN } from "./lib/samplePgn";
import { adoptSamplePlayer } from "./lib/defaultPlayer";
import { askPersistentStorageOnce, isFirefox } from "./lib/persistentStorage";
import { loadLibrary, findLibraryGame, importPgn, addPgnToLibrary, removeLibraryDuplicates, removeLibraryGames, restoreLibraryGames, clearAllData, type LibraryGame } from "./lib/library";
import { getAnalysis, hasValidAnalysis, loadAnalyses, removeAnalyses, saveAnalysis, type StoredAnalysis } from "./lib/analysisStore";
import { useTouchBoardArrows } from "./hooks/useTouchBoardArrows";
import { useTrainingMount } from "./hooks/useTrainingMount";
import { useRouteSync } from "./hooks/useRouteSync";
import { useAndroidBack } from "./hooks/useAndroidBack";
import { closeTopLayer } from "./hooks/useBackToClose";
import { useAnalysisRunner } from "./hooks/useAnalysisRunner";
import { useGameSync } from "./hooks/useGameSync";
import { isAnalysisDepth, loadAnalysisDepth, saveAnalysisDepth, type AnalysisDepth } from "./lib/analysisDepth";
import { appFaviconHref } from "./lib/appFavicon";
import { isLightAppTheme, loadReviewSettings, saveReviewSettings, type ReviewSettings } from "./lib/reviewSettings";
import { useBoardSound } from "./hooks/useBoardSound";
import { SettingsContext } from "./hooks/useSettings";
import AppNavigation, { type AppTab } from "./components/AppNavigation";
import Spotlight from "./components/Spotlight";
import BackBar from "./components/BackBar";
import { BackTitleSlot } from "./components/training/SessionHeading";
import LibraryPanel from "./components/library/LibraryPanel";
import { markGameOpened } from "./lib/openedGames";
import ConfirmDialog from "./components/ConfirmDialog";
import BulkAnalysisConfirm from "./components/library/BulkAnalysisConfirm";
import { BULK_CONFIRM_FROM } from "./lib/analysisSpeed";
import UndoToast from "./components/UndoToast";
import AnalysisDock from "./components/AnalysisDock";
import { canRemindTraining, onTrainingReminderOpened, syncTrainingReminder, type ReminderFocus } from "./lib/trainingReminder";
import { clampReviewPly, formatRoute, parseRoute, type Route } from "./lib/route";
import { forgetModelVoice } from "./lib/speech";
import { savingData } from "./lib/dataSaver";
import { takeInterruptedAnalysis } from "./lib/analysisResume";
import { useI18n } from "./hooks/useI18n";

// Views loaded on demand: the library (first screen) no longer waits for the training, review, position, settings and import code.
// The same chunks are fetched when the browser is idle (see the effect below), so opening a view after launch is instant.
const TrainingCenter = lazyPreloaded(() => import("./components/training/TrainingCenter"));
const SettingsView = lazyPreloaded(() => import("./components/SettingsView"));
const ImportView = lazyPreloaded(() => import("./components/ImportView"));
const PositionView = lazyPreloaded(() => import("./components/PositionView"));
const ReviewView = lazyPreloaded(() => import("./components/review/ReviewView"));
const preloadable = { training: TrainingCenter, settings: SettingsView, import: ImportView, position: PositionView, review: ReviewView };

/** Tab with no address: Training once a game is analysed (there are mistakes to replay); before that Games, where the next step is (import, then analyse). */
function defaultTab(games: LibraryGame[]): "library" | "training" {
  return games.some((game) => hasValidAnalysis(game.id)) ? "training" : "library";
}

/** Screen to open on load according to the address: the Review of an analysed game, otherwise the default tab. */
function initialView(games: LibraryGame[]) {
  const route = parseRoute(window.location.hash);
  if (route?.tab === "results") {
    const game = route.gameId ? games.find((item) => item.id === route.gameId) : undefined;
    const saved = game ? getAnalysis(game.id) : null;
    if (game && saved) return { tab: "results" as AppTab, game, review: saved.review, ply: clampReviewPly(route.ply, saved.review.moves.length), origin: route.origin };
  }
  return { tab: (route && route.tab !== "results" ? route.tab : defaultTab(games)) as AppTab, game: null, review: null, ply: 0, origin: "library" as const };
}

export default function App() {
  const { t } = useI18n();
  const [library, setLibrary] = useState<LibraryGame[]>(loadLibrary);
  const [initial] = useState(() => initialView(library));
  const [pgn, setPgn] = useState(initial.game?.pgn ?? "");
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [pendingSeries, setPendingSeries] = useState<LibraryGame[] | null>(null);
  const [undoDelete, setUndoDelete] = useState<{ games: LibraryGame[]; analyses: StoredAnalysis[]; label?: string } | null>(null);
  const dismissUndoDelete = useCallback(() => setUndoDelete(null), []);
  // Result of a library action that leaves no trace on screen (duplicates, game already present): brief banner, without Undo.
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const dismissInfoToast = useCallback(() => setInfoToast(null), []);
  // The games and analyses live only in the browser: once there are some, we ask it (once) not to purge them when space runs short.
  const hasGames = library.length > 0;
  // It waits for the banner of the import (“3 games added”) to go away, so its message does not replace that result.
  useEffect(() => {
    if (!hasGames || infoToast) return;
    const timer = window.setTimeout(() => {
      void askPersistentStorageOnce(isFirefox() ? () => setInfoToast(t("app.persistAsk")) : undefined).then((granted) => { if (granted === false) setInfoToast(t("app.persistDenied")); });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [hasGames, infoToast, t]);
  // Remembered Chess.com / Lichess accounts: their new games arrive on their own in the library.
  const sync = useGameSync(async (fetched) => { const added = await importPgn(fetched); setLibrary(loadLibrary()); return added; });
  const [trainingBack, setTrainingBack] = useState<{ label: string; go: () => void } | null>(null);
  const [depth, setDepthState] = useState<AnalysisDepth>(loadAnalysisDepth);
  const [result, setResult] = useState<ReviewResult | null>(initial.review);
  const [index, setIndex] = useState(initial.ply);
  // Game shown in the Review, and Review left for another tab (“Parties” then brings the user back to it).
  const openGameIdRef = useRef<string | null>(initial.game?.id ?? null);
  const reviewParkedRef = useRef(false);
  const [activeTab, setActiveTab] = useState<AppTab>(initial.tab);
  /** Tab the Review's back action returns to: the Progress curve or the game list. */
  const [reviewOrigin, setReviewOrigin] = useState<"library" | "training">(initial.origin);
  // Phone: the game summary comes before the Review, except from an exercise (specific move).
  const [reviewStarted, setReviewStarted] = useState(initial.origin === "training");
  const { progress, setProgress, busy, analyzingGameId, bulkAnalysis, bulkStatus, finished, dismissFinished, error, setError, analyze, analyzeSelectedGames, cancelBulkAnalysis, stopAnalysis } = useAnalysisRunner({ pgn, depth, setLibrary, setPgn, setResult, setIndex, setReviewOrigin, setReviewStarted, setActiveTab, openGameIdRef });
  // Global analysis banner: the library has its own bar, the Review its banner during the computation. “Terminée” clears as soon as the list is shown.
  const [focusGame, setFocusGame] = useState<{ id: string; at: number } | null>(null);
  /** Sample game just analysed: the page dims around the game row, then around the Training tab, and leaves the choice to the user. */
  const [spot, setSpot] = useState<"game" | "training" | null>(null);
  /** Then, once the sample game is open in the analysis: the page dims around the "next move" arrow, once. */
  const [arrowSpot, setArrowSpot] = useState(false);
  useEffect(() => {
    if (activeTab === "library" && finished) dismissFinished();
    if (activeTab !== "library") { setFocusGame(null); setSpot(null); }
    if (activeTab !== "library" && activeTab !== "results") setArrowSpot(false);
  }, [activeTab, finished, dismissFinished]);
  const mobile = useIsMobile();
  /** Phone: the place beside the back button where a training session writes its name. */
  const [backTitle, setBackTitle] = useState<HTMLDivElement | null>(null);
  // Settings open as an overlay over the current page (close: cross, click outside or Escape).
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Settings opened from “Indiquer mon pseudo”: the username field is highlighted. */
  const [highlightPlayer, setHighlightPlayer] = useState(false);
  /** The Settings drawer is closing: the tab is already no longer selected. */
  const [settingsClosing, setSettingsClosing] = useState(false);
  useEffect(() => { if (!settingsOpen) setSettingsClosing(false); }, [settingsOpen]);
  // Opening Settings (or leaving the Games tab) ends the sample-game guidance; the analysis may finish after that (see trySample).
  const guideableRef = useRef(true);
  guideableRef.current = activeTab === "library" && !settingsOpen;
  useEffect(() => { if (settingsOpen) { setSpot(null); setFocusGame(null); setArrowSpot(false); } }, [settingsOpen]);
  useEffect(forgetModelVoice, []);
  useTouchBoardArrows();
  const trainingVisited = useTrainingMount(activeTab, TrainingCenter.preload);
  // The other views are downloaded in the background once the first screen is up: without it the first visit would wait on the network.
  useEffect(() => {
    // Settings and Import are light and always one click away: fetched right after the first render, not at the idle moment.
    SettingsView.preload().catch(() => undefined);
    ImportView.preload().catch(() => undefined);
    // Slow link or data saver: only the light views are fetched ahead; training and position (the heavy ones) wait to be opened.
    const preload = () => { if (!savingData()) prefetchEngine(); Object.entries(preloadable).forEach(([name, view]) => { if (!savingData() || (name !== "training" && name !== "position")) view.preload().catch(() => undefined); }); };
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(preload, 2000);
    return () => window.clearTimeout(timer);
  }, []);
  const [reviewSettings, setReviewSettings] = useState<ReviewSettings>(loadReviewSettings);
  const { playBoardSound, boardSoundError, clearBoardSoundError } = useBoardSound(reviewSettings.showBoardSounds, 1.2);

  useEffect(() => {
    const light = isLightAppTheme(reviewSettings.appTheme);
    document.documentElement.dataset.appTheme = reviewSettings.appTheme;
    document.documentElement.dataset.appScheme = light ? "light" : "dark";
    document.documentElement.dataset.lastMove = reviewSettings.lastMoveHighlight ? "on" : "off";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", !light ? "#11110f" : reviewSettings.appTheme === "clair" ? "#f3eee7" : "#f3f2ee");
    document.querySelector('link[rel="icon"]')?.setAttribute("href", appFaviconHref(reviewSettings.appTheme));
    saveReviewSettings(reviewSettings);
  }, [reviewSettings]);

  // Daily training reminder (Android): rescheduled at every launch, in case the device lost it.
  // Active by default: if Android refuses notifications, the switch goes back to “off” rather than lying.
  useEffect(() => {
    void syncTrainingReminder(reviewSettings.trainingReminder, reviewSettings.trainingReminderTime).then((ok) => {
      if (!ok && canRemindTraining()) setReviewSettings((current) => (current.trainingReminder ? { ...current, trainingReminder: false } : current));
    });
  }, [reviewSettings.trainingReminder, reviewSettings.trainingReminderTime]);

  // Tap on the training notification: lands on training, settings closed.
  // Tap on the notification: training starts a session (targeted at the weak point if the text named it).
  const [sessionRequest, setSessionRequest] = useState<{ at: number; focus: ReminderFocus } | null>(null);
  useEffect(() => onTrainingReminderOpened((focus) => {
    setSettingsOpen(false);
    setActiveTab("training");
    setSessionRequest({ at: Date.now(), focus });
  }), []);

  // Page reloaded in the middle of an analysis (phone locked, tab closed): the analysis restarts by itself,
  // with the positions already cached; games analysed since (or deleted) are skipped.
  const resumeChecked = useRef(false);
  useEffect(() => {
    if (resumeChecked.current) return;
    resumeChecked.current = true;
    const interrupted = takeInterruptedAnalysis();
    if (!interrupted) return;
    const games = interrupted.gameIds
      .map((id) => library.find((game) => game.id === id))
      .filter((game): game is LibraryGame => !!game && !hasValidAnalysis(game.id));
    if (games.length === 1) void analyze(games[0], { openResult: interrupted.openResult });
    else if (games.length > 1) void analyzeSelectedGames(games);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setDepth(nextDepth: number) {
    if (!isAnalysisDepth(nextDepth)) return;
    setDepthState(nextDepth);
    saveAnalysisDepth(nextDepth);
  }

  function openSavedAnalysis(game: LibraryGame, origin: "library" | "training" = "library", ply = 0) {
    const saved = getAnalysis(game.id);

    if (!saved) {
      // From the list, the analysed game stays in place: it is opened whenever the user wants.
      void analyze(game, { openResult: false });
      return;
    }

    openGameIdRef.current = game.id;
    markGameOpened(game.id, loadAnalyses().map((entry) => entry.gameId));
    setPgn(game.pgn);
    setResult(saved.review);
    setIndex(clampReviewPly(ply, saved.review.moves.length));
    setError("");
    setProgress({ done: 0, total: 0, label: "" });
    setReviewOrigin(origin);
    setReviewStarted(origin === "training");
    setActiveTab("results");
  }

  /** First launch, empty library: the sample game is imported and analysed in place; the user opens it (or Training) when they want. */
  async function trySample() {
    if (busy || bulkAnalysis) return;
    addPgnToLibrary(SAMPLE_PGN);
    setLibrary(loadLibrary());
    const game = findLibraryGame(SAMPLE_PGN);
    if (!game) return;
    adoptSamplePlayer();
    const failure = await analyze(game, { openResult: false });
    if (failure || !guideableRef.current) return; // the user went elsewhere while it was analysing: no guidance over another page
    setFocusGame({ id: game.id, at: Date.now() });
    setSpot("game");
    setArrowSpot(true);
  }

  /** Click on “terminée”: one game opens; several go back to the list, scrolled to the last one analysed. */
  function openFinished() {
    if (!finished) return;
    const games = finished.gameIds.map((id) => library.find((game) => game.id === id)).filter((game): game is LibraryGame => !!game);
    dismissFinished();
    if (games.length === 1) openSavedAnalysis(games[0]);
    else if (games.length > 1) { setActiveTab("library"); setFocusGame({ id: games[games.length - 1].id, at: Date.now() }); }
  }
  const dockRunning = activeTab !== "results" && (bulkAnalysis || analyzingGameId)
    ? { gameId: bulkAnalysis?.gameId || analyzingGameId || "", current: bulkAnalysis?.current ?? 1, total: bulkAnalysis?.total ?? 1, games: bulkAnalysis?.games }
    : null;
  const dockFinished = activeTab !== "library" && !dockRunning && !busy ? finished : null;

  /** Phone and desktop: Back button at the top of the content, towards the previous screen (Review → Summary → Games; exercise → list). The Summary exists only on phone. */
  const back = activeTab === "import" ? { label: t("nav.library"), go: () => setActiveTab("library") }
    : mobile && activeTab === "results" && result && reviewStarted && reviewOrigin === "library" ? { label: t("nav.summary"), go: () => setReviewStarted(false) }
    : activeTab === "results" && result ? { label: reviewOrigin === "training" ? t("nav.progress") : t("nav.library"), go: () => setActiveTab(reviewOrigin) }
    // Training: an exercise or a session (Traps) is started → the arrow replaces the Training tab.
    : activeTab === "training" && trainingBack ? trainingBack
    : undefined;

  function navigate(tab: AppTab) {
    if (tab === "settings") {
      setSettingsOpen(true);
      return;
    }
    setSettingsOpen(false);
    if (tab === "library") {
      // “Parties” is one tab for the list, the import and the Review: from another tab it reopens the screen that was left, and on it nothing happens (the Back bar goes up a screen).
      if (activeTab === "library" || activeTab === "import" || activeTab === "results") return;
      setActiveTab(reviewParkedRef.current && result ? "results" : "library");
      reviewParkedRef.current = false;
      return;
    }
    reviewParkedRef.current ||= activeTab === "results";
    setActiveTab(tab);
  }

  /** Opens the screen written in the address and returns the address actually shown (Review not found: the list). */
  function applyRoute(route: Route | null): string {
    setSettingsOpen(false);
    reviewParkedRef.current = false;
    if (route?.tab === "results") {
      const game = route.gameId ? library.find((item) => item.id === route.gameId) : undefined;
      const saved = game ? getAnalysis(game.id) : null;
      if (game && saved) {
        const ply = clampReviewPly(route.ply, saved.review.moves.length);
        openSavedAnalysis(game, route.origin, ply);
        return formatRoute({ ...route, ply });
      }
    }
    const tab = route ? (route.tab !== "results" ? route.tab : "library") : defaultTab(library);
    setActiveTab(tab);
    return formatRoute({ tab });
  }

  useRouteSync({ activeTab, index, result, openGameIdRef, reviewOrigin, applyRoute });
  // Android back button: closes the open window or menu, then goes up one screen like the Back button.
  useAndroidBack(() => {
    if (closeTopLayer()) return true;
    if (back) { back.go(); return true; }
    return false;
  });

  async function handleImportToLibrary(file: File | undefined) {
    if (!file) return;

    setError("");

    try {
      const content = await file.text();

      if (!content.trim()) {
        setError(t("app.fileEmpty"));
        return;
      }

      setProgress({ done: 0, total: 0, label: t("app.importing") });
      const imported = (await importPgn(content)).length;

      setLibrary(loadLibrary());

      setProgress({
        done: imported,
        total: imported,
        label:
          imported > 0
            ? t("app.importAdded", { count: imported })
            : t("app.importNone"),
      });
    } catch (err) {
      setProgress({ done: 0, total: 0, label: "" });
      setError(
        err instanceof Error
          ? err.message
          : t("app.importFailed"),
      );
    }
  }

  function handleRemoveDuplicates() {
    const before = loadLibrary();
    const removed = removeLibraryDuplicates(hasValidAnalysis);
    const after = loadLibrary();
    setLibrary(after);
    if (removed === 0) {
      setInfoToast(t("app.noDuplicates"));
      return;
    }
    // The analyses of duplicates stay in memory (only the games leave the library): undoing just restores the games.
    const kept = new Set(after.map((game) => game.id));
    setUndoDelete({ games: before.filter((game) => !kept.has(game.id)), analyses: [], label: removed === 1 ? t("app.duplicateRemoved") : t("app.duplicatesRemoved", { count: removed }) });
  }

  function handleDeleteGames(games: LibraryGame[]) {
    const ids = games.map((game) => game.id);
    const analyses = ids.map((id) => getAnalysis(id)).filter((entry): entry is StoredAnalysis => entry !== undefined);
    const removed = removeLibraryGames(ids);
    removeAnalyses(ids);
    setLibrary(loadLibrary());
    if (removed > 0) setUndoDelete({ games, analyses });
  }

  function handleUndoDelete() {
    if (!undoDelete) return;
    restoreLibraryGames(undoDelete.games);
    undoDelete.analyses.forEach((entry) => { try { saveAnalysis(entry); } catch { /* invalid analysis: the game comes back without it */ } });
    setLibrary(loadLibrary());
    setUndoDelete(null);
  }

  function handleAddPgnToLibrary() {
    setError("");

    try {
      const added = addPgnToLibrary(pgn);
      setLibrary(loadLibrary());

      const label = added.length > 0 ? t("app.gameAdded", { count: added.length }) : t("app.gameAlreadyThere");
      setProgress({ done: added.length, total: added.length, label });
      // The user leaves Import for Games, where this label is no longer shown: the banner keeps the result visible.
      setInfoToast(label);

      setActiveTab("library");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("app.addPgnFailed"),
      );
    }
  }

  async function performReset() {
    setConfirmingReset(false);
    await clearAllData();
    // Screens that stay mounted still hold the erased data and could save it again: reload to read everything afresh.
    window.location.reload();
  }

  // Each screen is named in the browser tab and, for screen readers, by a heading; the home screen keeps the app's title.
  const screenName = t(settingsOpen ? "nav.settings" : ({ library: "nav.library", training: "nav.training", position: "nav.position", results: "nav.review", import: "import.title", settings: "nav.settings" } as const)[activeTab]);
  const atHome = activeTab === "library" && !settingsOpen;
  useEffect(() => { document.title = atHome ? t("app.tabTitle") : `${screenName} · Chessgraal`; }, [atHome, screenName, t]);

  // Stable callbacks: Training (memoised, kept mounted) does not re-render on every move of the Review.
  const trainingOpenRef = useRef<(gameId: string, ply?: number) => void>(() => undefined);
  useEffect(() => {
    trainingOpenRef.current = (gameId, ply) => {
      const game = library.find((item) => item.id === gameId);
      if (game && !busy) openSavedAnalysis(game, "training", ply);
    };
  });
  const openGameFromTraining = useCallback((gameId: string, ply?: number) => trainingOpenRef.current(gameId, ply), []);
  const openImportFromTraining = useCallback(() => setActiveTab("import"), []);
  const trainingAnalyzeRef = useRef<(games: LibraryGame[]) => void>(() => undefined);
  useEffect(() => { trainingAnalyzeRef.current = (games) => void analyzeSelectedGames(games); });
  const analyzeFromTraining = useCallback((games: LibraryGame[]) => trainingAnalyzeRef.current(games), []);
  // “Explore” in a workshop: the Position view opens on the displayed position, free to play and analyse.
  const openPositionFromTraining = useCallback((fen: string, flipped: boolean, past: string[]) => { openPositionSession(fen, flipped, past); setActiveTab("position"); }, []);

  return (
    <SettingsContext.Provider value={reviewSettings}>
    <main className="app-shell">
      <button type="button" className="skip-link" onClick={() => document.getElementById("app-view")?.focus()}>{t("nav.skip")}</button>
      <h1 className="sr-only">Chessgraal</h1>
      {/* The other screens have their own visible heading. */}
      {(activeTab === "results" || activeTab === "position") && <h2 className="sr-only">{screenName}</h2>}
      {pendingSeries && (
        <BulkAnalysisConfirm games={pendingSeries} depth={depth} onCancel={() => setPendingSeries(null)} onConfirm={() => { const games = pendingSeries; setPendingSeries(null); void analyzeSelectedGames(games); }} />
      )}
      {confirmingReset && (
        <ConfirmDialog title={t("app.resetTitle")} confirmLabel={t("app.resetConfirm")} onConfirm={performReset} onCancel={() => setConfirmingReset(false)}>
          <p>{t("app.resetIntro")}</p>
          <ul>
            <li>{t("app.resetLibrary", { count: library.length })}</li>
            <li>{t("app.resetHistory")}</li>
            <li>{t("app.resetProgress")}</li>
            <li>{t("app.resetSaved")}</li>
          </ul>
          <p><strong>{t("app.resetWarning")}</strong>{t("app.resetWarningRest")}</p>
        </ConfirmDialog>
      )}
      {undoDelete && (
        <UndoToast
          key={undoDelete.games.map((game) => game.id).join(",")}
          message={undoDelete.label ?? (undoDelete.games.length === 1 ? t("app.gameDeleted") : t("app.gamesDeleted", { count: undoDelete.games.length }))}
          onUndo={handleUndoDelete}
          onDismiss={dismissUndoDelete}
        />
      )}
      {infoToast && !undoDelete && <UndoToast message={infoToast} onDismiss={dismissInfoToast} duration={Math.min(10000, Math.max(4000, infoToast.length * 80))} />}
      {sync.notice && !undoDelete && !infoToast && !busy && (
        <UndoToast
          message={[
            sync.notice.games.length ? t("app.syncAdded", { count: sync.notice.games.length }) : sync.notice.sites.length ? t("app.syncNone", { sites: sync.notice.sites.join(", ") }) : "",
            sync.notice.failed.length ? t("app.syncFailed", { sites: sync.notice.failed.join(", ") }) : "",
          ].filter(Boolean).join(" ")}
          actionLabel={t("app.syncAnalyze")}
          onUndo={sync.notice.games.length ? () => { void analyzeSelectedGames(sync.notice!.games); sync.dismiss(); } : undefined}
          onDismiss={sync.dismiss}
          duration={sync.notice.games.length ? 15000 : 5000}
        />
      )}
      {(dockRunning || dockFinished) && (
        <AnalysisDock running={dockRunning} finished={dockFinished} games={library} progress={progress} depth={depth} onStop={cancelBulkAnalysis} onOpen={openFinished} onDismiss={dismissFinished} />
      )}
      <AppNavigation
        activeTab={settingsOpen && !settingsClosing ? "settings" : activeTab}
        onNavigate={navigate}
        engineDepth={depth}
      />
      {spot && (
        <Spotlight
          target={spot === "game" ? `[data-game-id="${focusGame?.id ?? ""}"]` : '.app-tab[data-tab-id="training"]'}
          caption={spot === "game" ? t("spotlight.game") : t("spotlight.training")}
          onNext={() => setSpot(spot === "game" ? "training" : null)}
        />
      )}
      {arrowSpot && activeTab === "results" && result && (!mobile || reviewStarted) && (
        <Spotlight target='[data-nav="next"]' caption={t("spotlight.next")} onNext={() => setArrowSpot(false)} />
      )}

      <div className="app-view" id="app-view" tabIndex={-1} data-tab={activeTab}>
        {back && <BackBar label={back.label} onBack={back.go} covered={settingsOpen} titleRef={setBackTitle} />}
        {activeTab === "library" && (
          <section className="library-view">
            <LibraryPanel
              games={library}
              analyzingGameId={analyzingGameId}
              onImport={() => setActiveTab("import")}
              onSync={sync.refresh}
              onNotice={setInfoToast}
              syncing={sync.syncing}
              onTrySample={() => void trySample()}
              onOpenSettings={() => { setHighlightPlayer(true); setSettingsOpen(true); }}
              onRemoveDuplicates={handleRemoveDuplicates}
              onDeleteGames={handleDeleteGames}
              onResetAll={() => setConfirmingReset(true)}
              onAnalyzeSelected={(games) => (games.length > BULK_CONFIRM_FROM ? setPendingSeries(games) : void analyzeSelectedGames(games))}
              focusGame={focusGame}
              analysisBusy={busy || bulkAnalysis !== null}
              bulkProgress={bulkAnalysis}
              bulkStatus={bulkStatus}
              positionProgress={progress}
              analysisError={error}
              onAnalyze={(game) => {
                if (!busy) openSavedAnalysis(game);
              }}
            />
          </section>
        )}

        {activeTab === "training" && !trainingVisited && (
          <TrainingSkeleton />
        )}
        {trainingVisited && (
          <div hidden={activeTab !== "training"} style={activeTab === "training" ? { display: "contents" } : undefined}>
            <Suspense fallback={<TrainingSkeleton />}>
              <BackTitleSlot.Provider value={mobile && activeTab === "training" ? backTitle : null}>
                <TrainingCenter
                  active={activeTab === "training"}
                  sessionRequest={sessionRequest}
                  onBackChange={setTrainingBack}
                  onImport={openImportFromTraining}
                  onAnalyzeGames={analyzeFromTraining}
                  analysisBusy={busy || bulkAnalysis !== null}
                  onOpenPosition={openPositionFromTraining}
                  onOpenGame={openGameFromTraining}
                />
              </BackTitleSlot.Provider>
            </Suspense>
          </div>
        )}

        {settingsOpen && (
          <Suspense fallback={null}>
          <SettingsView
            highlightPlayer={highlightPlayer}
            onClose={() => { setSettingsOpen(false); setSettingsClosing(false); setHighlightPlayer(false); }}
            onClosing={() => setSettingsClosing(true)}
            depth={depth}
            onDepthChange={setDepth}
            busy={busy}
            settings={reviewSettings}
            onSettingsChange={setReviewSettings}
            onBoardSoundsToggle={(enabled) => {
              if (enabled) playBoardSound("move", true);
              else clearBoardSoundError();
            }}
            boardSoundError={boardSoundError}
          />
          </Suspense>
        )}

        {activeTab === "import" && (
          <Suspense fallback={null}>
          <ImportView
            pgn={pgn}
            onPgnChange={setPgn}
            busy={busy}
            analyzingPastedPgn={busy && !analyzingGameId}
            progressLabel={progress.label}
            progressDone={progress.done}
            progressTotal={progress.total}
            error={error}
            onImportFileToLibrary={(file) => void handleImportToLibrary(file)}
            onAddToLibrary={handleAddPgnToLibrary}
            onAddFetched={async (fetched) => { const added = (await importPgn(fetched)).length; setLibrary(loadLibrary()); return added; }}
            onOpenLibrary={() => setActiveTab("library")}
            onAnalyze={() => void analyze()}
            onStopAnalysis={stopAnalysis}
          />
          </Suspense>
        )}

        {activeTab === "position" && (
          <Suspense fallback={<PositionSkeleton />}><PositionView depth={depth} playBoardSound={playBoardSound} /></Suspense>
        )}

        {activeTab === "results" && result && (
          <Suspense fallback={<ReviewSkeleton />}>
            <BackTitleSlot.Provider value={mobile ? backTitle : null}>
          <ReviewView
            result={result}
            pgn={pgn}
            index={index}
            onIndexChange={setIndex}
            depth={depth}
            busy={busy}
            analysisProgress={progress}
            analysisError={error}
            started={reviewStarted}
            onStartedChange={setReviewStarted}
            onStopAnalysis={cancelBulkAnalysis}
            playBoardSound={playBoardSound}
            gameId={openGameIdRef.current}
          />
            </BackTitleSlot.Provider>
          </Suspense>
        )}
      </div>
    </main>
    </SettingsContext.Provider>
  );
}