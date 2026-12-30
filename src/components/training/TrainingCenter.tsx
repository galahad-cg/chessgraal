import "../../styles/views/lazy.css";
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { BookMarked, BookOpen, Crown, Download, Play, Puzzle as PuzzleIcon, Target, X, ScanSearch } from "lucide-react";
import type { ReviewMove } from "../../lib/types";
import ExercisePanel from "./ExercisePanel";
import DiagnosticPanel from "./DiagnosticPanel";
import InspectorTabs from "../InspectorTabs";
import { useIsMobile } from "../../lib/mobile";
import BoardWorkspace from "../review/BoardWorkspace";
import { buildAdaptiveSession, difficultyOf, isDue } from "../../lib/adaptive";
import { positionKey, readStats, readTrainingData, type PracticeItem, type PracticeStats, type TrainingData } from "../../lib/trainingQueue";
import { loadAdaptive } from "../../lib/adaptiveStore";
import { getDefaultPlayer, setDefaultPlayer } from "../../lib/defaultPlayer";
import { resolvePlayerColor } from "../../lib/diagnosticSamples";
import { SAMPLE_PLAYER } from "../../lib/samplePgn";
import PlayerPrompt from "./PlayerPrompt";
import { L } from "../../lib/hints/core";
import type { LibraryGame } from "../../lib/library";
import { TrainingSkeleton } from "../TrainingSkeleton";
import ConfirmDialog from "../ConfirmDialog";
import TrainingProgressPanel from "./TrainingProgressPanel";
import { DailyPuzzleButton, FavoritesButton, OpeningsButton, PuzzleRushButton, TrapsButton } from "./TrainingShortcuts";
import type { Scope } from "./MyTraining";
import { exerciseContextFor } from "./exerciseContext";
import ThemeExercises from "./ThemeExercises";
import PuzzleTrainer from "./PuzzleTrainer";
import { useDailyPuzzle } from "./useDailyPuzzle";
import EndgameTrainer from "./EndgameTrainer";
import TrapTrainer from "./TrapTrainer";
import OpeningLearner from "./OpeningLearner";
import { favoritesRevision, loadFavorites, subscribeFavorites } from "../../lib/favorites";
import RepertoireTrainer from "./RepertoireTrainer";
import { loadRepertoireState, pickRepertoire, REPERTOIRE_SESSION_SIZE, repertoireToMove } from "../../lib/repertoire";
import { ENDGAME_FAMILIES, ENDGAME_GOAL_LABELS, ENDGAME_SESSION_SIZE, endgameLearned, endgameToMove, loadEndgameState, loadEndgames, pickEndgames, type EndgameDrill } from "../../lib/endgames";
import { dailyStatus, loadDailyState } from "../../lib/puzzleModes";
import { loadThreatReading, missedSignals, sessionHabits, sessionHabitsComment, weakestAnswer } from "../../lib/threatReading";
import { showsSignal, trainsAnswerKind } from "../../lib/habitFocus";
import OpeningStats from "./OpeningStats";
import EndgameStats from "./EndgameStats";
import { endgameCostLine } from "../../lib/endgameStats";
import MotifStats from "./MotifStats";
import { type TacticThemeId } from "../../lib/tacticThemes";
import { PUZZLE_SESSION_SIZE, loadPuzzles, loadPuzzleState, openPuzzle, pickPuzzles, puzzleToMove, type Puzzle, type PuzzleState } from "../../lib/puzzles";
import { longestMate, medalWorth, mistakeLevel } from "../../lib/themeRatings";
import FlawStats from "./FlawStats";
import { CoachBubble, TypedText } from "./ExerciseFeedback";
import { useI18n } from "../../hooks/useI18n";
import { useBackToClose } from "../../hooks/useBackToClose";
import { flawSessionVerdict } from "../../lib/recurringFlaw";
import MedalWonDialog from "./MedalWonDialog";
import { announceMedals, markMedalsShown, medalsRevision, pendingMedals, seedShownMedals, subscribeMedals, type AwardId } from "../../lib/medalAwards";
import { countMastery, lastCount } from "../../lib/mastery";
import SessionSummaryDialog from "./SessionSummaryDialog";
import { activeStreak, dailyGoalLine, dayKey, todayPositions, weekDays } from "../../lib/dailyGoal";
import { cupLine, cupWon, markCupSeen, markRecapSeen, pastWeeks, readCupSeen, readRecapSeen, recapDue } from "../../lib/weekCups";
import { loadOpeningTable, openingName, type OpeningTable } from "../../lib/openings";
import { WEAKNESS_META, type WeaknessId } from "../../lib/diagnostic";
import { inputPending } from "../../lib/inputPending";

import { LAST_STAGE, useTrainingAnalysis } from "./useTrainingAnalysis";
import { NO_DATA, keepIfSame, sameTrainingData } from "./trainingRefresh";
import { FOCUS_SESSIONS, ATELIERS, BILAN, isAtelier, isBilan, type AtelierId, type BilanId, type InspectorTab } from "./trainingTabs";
import { clearPausedSession, clearPausedWorkshop, loadPausedSession, loadPausedWorkshop, savePausedSession, savePausedWorkshop, type PausedSession, type WorkshopKind } from "../../lib/pausedSession";
import { retryPlaces, withRetry } from "../../lib/sessionRetry";
import { readSessions, saveSession, sessionEnd, subscribePractice, type SessionRecord } from "./trainingSessions";
import { CupShelf, StreakHeading } from "./WeekCard";
import WeekRecapDialog, { CupWonDialog } from "./WeekRecapDialog";
import { rememberReminderWeakness, resyncTrainingReminder } from "../../lib/trainingReminder";
import { SegmentedControl } from "../SegmentedControl";
import { SessionStrip, SessionStripSlot } from "./SessionStrip";
import { DrillPlayerSlots } from "./DrillStage";
import { OpenPositionContext } from "./ExploreButton";

const FOCUS_ICON: Record<string, typeof Crown> = { endgame: Crown, opening: BookOpen };

/** Does the item's position belong to this theme? */
/** `retry`: position failed (or found with two hints) earlier in the session, back for a second try. */
type SessionItem = PracticeItem & { retry?: boolean };

function hasTheme(themesByKey: Map<string, WeaknessId[]>, item: PracticeItem, id: WeaknessId): boolean {
  return Boolean(item.move && themesByKey.get(positionKey(item.move))?.includes(id));
}

/** Stays mounted when the tab is hidden: the session and the exercise in progress are kept. */
/** `onOpenGame`: opens the analysis of a game (point of the accuracy curve). */
/** Tab shown, kept for the life of the browser tab so that a reload does not go back to “Mon jeu”. */
const TAB_KEY = "chessgraal-training-tab";
/** Games analysed by the first launch from Training: a diagnosis asks for 5, ideally 10. */
const FIRST_ANALYSIS_GAMES = 10;
const SAVED_TABS: readonly InspectorTab[] = ["themes", "puzzles", "finales", "openings", "traps", "progress"];
/** Sections that have since moved: the diagnosis into Progress, the repertoire into the Openings workshop. */
const MOVED_TABS: Record<string, InspectorTab> = { diagnostic: "progress", repertoire: "openings" };
/**
 * Level of your own mistakes a session starts with: the medal of its theme, or without a theme the one your puzzle rating is worth.
 * A mate has its length for difficulty, already set by the medal: a missed one always stays at level 1.
 */
const sessionLevel = (puzzles: PuzzleState, theme?: TacticThemeId) =>
  theme === "mate" ? 1 : mistakeLevel(theme ? puzzles.themes[theme]?.medal ?? null : medalWorth(puzzles.rating, puzzles.log.length));

function readSavedTab(): InspectorTab {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return SAVED_TABS.find((tab) => tab === saved) ?? MOVED_TABS[saved ?? ""] ?? "progress";
  } catch { return "progress"; }
}

/** The resumable session that earns this medal; none for the traps and the openings. */
const medalSlot = (id: AwardId): WorkshopKind | null => (id === "traps" || id === "openings" ? null : id === "endgames" ? "endgame" : "puzzle");
/** Counted as soon as the session ends, for its medal to be in the summary. */
function countEndgames() {
  const total = lastCount("endgames")?.total;
  if (!total) return;
  const state = loadEndgameState();
  countMastery("endgames", Object.keys(state.entries).filter((id) => endgameLearned(state, id)).length, total);
  announceMedals();
}

function TrainingCenter({ active = true, sessionRequest = null, onOpenGame, onBackChange, onImport, onAnalyzeGames, analysisBusy = false, onOpenPosition }: { active?: boolean; sessionRequest?: { at: number; focus: "weakness" | "any" } | null; onOpenGame?: (gameId: string, ply?: number) => void; onBackChange?: (back: { label: string; go: () => void } | null) => void; onImport?: () => void; onAnalyzeGames?: (games: LibraryGame[]) => void; analysisBusy?: boolean; onOpenPosition?: (fen: string, flipped: boolean, past: string[]) => void }) {
  const [stats, setStats] = useState<PracticeStats>(readStats);
  const [sessions, setSessions] = useState<SessionRecord[]>(readSessions);
  // Read at step 1 (outside the first render): reading and parsing the JSON is what weighs the most.
  const [trainingData, setTrainingData] = useState<TrainingData>(NO_DATA);
  const [stage, setStage] = useState(0);
  const [tableSettled, setTableSettled] = useState(false);
  useEffect(() => {
    // Step 4 waits for the openings table (loaded in the background) so as not to recompute everything in one block afterwards.
    if (stage >= LAST_STAGE || (stage === 3 && !tableSettled)) return;
    let timer = 0;
    const step = () => {
      // A pending press or scroll takes precedence over the next step: mounting ahead does not delay the user's hand.
      if (inputPending()) { timer = window.setTimeout(step, 100); return; }
      if (stage === 0) setTrainingData(readTrainingData());
      setStage(stage + 1);
    };
    timer = window.setTimeout(step, 0);
    return () => window.clearTimeout(timer);
  }, [stage, tableSettled]);
  // Username from the Settings reread at every return to the tab: the calculations that depend on it (fallback of `resolvePlayerColor`) are redone when it changes.
  const [followedPlayer, setFollowedPlayer] = useState(getDefaultPlayer);
  const [adaptive, setAdaptive] = useState(loadAdaptive);
  // Your own mistakes follow the medals of the puzzles; their mates, the one of the “Mate” theme.
  const [puzzleState, setPuzzleState] = useState(loadPuzzleState);
  const mateLimit = longestMate(puzzleState.themes.mate?.medal ?? null);
  const centerRef = useRef<HTMLElement | null>(null);
  // We arrive on “Mon jeu” (first tab); the Workshops stay one click away. A reload of the page comes back to the tab it was on.
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(readSavedTab);
  const [lastAtelier, setLastAtelier] = useState<AtelierId>(() => { const saved = readSavedTab(); return isAtelier(saved) ? saved : "puzzles"; });
  // The hub offers the favourite series as soon as a star is given in a workshop.
  useSyncExternalStore(subscribeFavorites, favoritesRevision);
  useState(seedShownMedals);
  const medalsChanged = useSyncExternalStore(subscribeMedals, medalsRevision);
  /** Location, in the large zone on the left, where the Traps workshop places its board. */
  const [calcStage, setCalcStage] = useState<HTMLElement | null>(null);
  const [stripSlot, setStripSlot] = useState<HTMLElement | null>(null);
  // Banner slots above and below the workshops board (drills portal their “White / Black” banners and captured pieces into them).
  const [topPlayerSlot, setTopPlayerSlot] = useState<HTMLElement | null>(null);
  const [bottomPlayerSlot, setBottomPlayerSlot] = useState<HTMLElement | null>(null);
  const playerSlots = useMemo(() => ({ top: topPlayerSlot, bottom: bottomPlayerSlot }), [topPlayerSlot, bottomPlayerSlot]);
  const [lastBilan, setLastBilan] = useState<BilanId>(() => { const saved = readSavedTab(); return isBilan(saved) ? saved : "progress"; });
  useEffect(() => {
    // An exercise needs the move it was opened from: it is not restored.
    if (inspectorTab !== "exercise") try { sessionStorage.setItem(TAB_KEY, inspectorTab); } catch { /* The tab is only not remembered. */ }
  }, [inspectorTab]);
  function selectTab(tab: InspectorTab) {
    if (isAtelier(tab)) setLastAtelier(tab);
    if (isBilan(tab)) setLastBilan(tab);
    setInspectorTab(tab);
  }
  /** Tab an exercise was launched from: the end of the exercise (finished, quit, back) returns there, not to the first tab. */
  const exerciseOrigin = useRef<InspectorTab>("progress");
  function showExercise() {
    if (inspectorTab !== "exercise") exerciseOrigin.current = inspectorTab;
    setInspectorTab("exercise");
  }
  // Theme to open on arriving at the Themes tab from Progress.
  const [focusTheme, setFocusTheme] = useState<TacticThemeId | null>(null);
  const [selected, setSelected] = useState<ReviewMove | null>(null);
  // Exercise opened from the queue during a session: the session is paused and resumes on closing.
  const [detour, setDetour] = useState<ReviewMove | null>(null);
  const [sessionItems, setSessionItems] = useState<SessionItem[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  // Problem of the day session: its summary is the problem's, not a session's.
  const [sessionDaily, setSessionDaily] = useState(false);
  /** Theme or problem list the player picked for this session; null when the family name says it all. */
  const [sessionName, setSessionName] = useState<string | null>(null);
  /** Session of problems, endgames or repertoire (and not of your mistakes): no line about the daily goal nor comment at the end. */
  const [sessionBank, setSessionBank] = useState(false);
  const [starting, setStarting] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);  const [sessionFinished, setSessionFinished] = useState<SessionRecord | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState("");
  const [sessionProgress, setSessionProgress] = useState({ attempts: 0, successes: 0, held: 0, completed: 0 });
  const [sessionFlaw, setSessionFlaw] = useState<string | null>(null);
  /** Exercises already passed before those of `sessionItems` (resumed session): the counter and the total stay those of the original session. */
  const [sessionOffset, setSessionOffset] = useState(0);
  const [sessionId, setSessionId] = useState("");
  /** Duration already accumulated before the resume, and start of the current stretch: the pause does not count in the duration. */
  const priorSeconds = useRef(0);
  const segmentStart = useRef(Date.now());
  /** Index of the last exercise answered in the session: resuming starts after it, with or without “Next”. */
  const answeredIndex = useRef<number | null>(null);
  const { t, language } = useI18n();
  // Interrupted session: saved at every exercise (leaving, changing tab or closing the app does not lose it), resumed from the home page.
  const [paused, setPaused] = useState(loadPausedSession);
  // Problems and endgames each have their own interrupted session: none replaces another.
  const loadWorkshops = () => ({ puzzle: loadPausedWorkshop("puzzle"), endgame: loadPausedWorkshop("endgame") });
  const [workshops, setWorkshops] = useState(loadWorkshops);
  /** Kind of the current session if it is a resumable workshop one (not the problem of the day nor the repertoire). */
  const [workshopKind, setWorkshopKind] = useState<WorkshopKind | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState<"games" | WorkshopKind | null>(null);
  /** Launch awaiting confirmation: a session of the same family is paused and this launch would replace it. */
  const [pendingStart, setPendingStart] = useState<{ slot: "games" | WorkshopKind; start: () => void } | null>(null);
  useEffect(() => {
    if (!sessionActive) { setPaused(loadPausedSession()); setWorkshops(loadWorkshops()); return; }
    const seconds = priorSeconds.current + Math.max(0, Math.round((Date.now() - segmentStart.current) / 1000));
    const done = answeredIndex.current === sessionIndex ? 1 : 0;
    const common = { index: sessionIndex + done, offset: sessionOffset, startedAt: sessionStartedAt, id: sessionId, progress: { ...sessionProgress, completed: sessionProgress.completed + done }, seconds };
    if (sessionName) Object.assign(common, { name: sessionName });
    const retries = retryPlaces(sessionItems);
    if (retries.length) Object.assign(common, { retries });
    if (workshopKind) { savePausedWorkshop({ ...common, kind: workshopKind, moves: sessionItems.map((item) => item.move as ReviewMove) }); return; }
    // The problem of the day and the repertoire are not in the mistakes queue: they are not resumed.
    if (sessionItems.some((item) => !item.move || item.classification === "puzzle" || item.classification === "endgame" || item.classification === "repertoire")) return;
    savePausedSession({ ...common, keys: sessionItems.map((item) => positionKey(item.move as ReviewMove)), flaw: sessionFlaw });
  }, [sessionActive, sessionItems, sessionIndex, sessionFlaw, sessionOffset, sessionStartedAt, sessionId, sessionProgress, workshopKind, sessionName]);

  // A puzzle shown stays open until it is answered: leaving the session does not get rid of it.
  const shownItem = sessionActive && workshopKind === "puzzle" ? sessionItems[sessionIndex] : undefined;
  const shownPuzzle = shownItem?.retry ? undefined : shownItem?.move?.puzzle?.id;
  useEffect(() => { if (shownPuzzle && answeredIndex.current !== sessionIndex) openPuzzle(shownPuzzle); }, [shownPuzzle, sessionId]);

  /** The session whose medals are being presented, and the one waiting for them to be seen before it starts. */
  const [medalSession, setMedalSession] = useState<SessionRecord | null>(null);
  const [afterMedals, setAfterMedals] = useState<{ start: () => void } | null>(null);

  const [openingTable, setOpeningTable] = useState<OpeningTable | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOpeningTable().then((table) => !cancelled && setOpeningTable(table)).catch(() => undefined).finally(() => !cancelled && setTableSettled(true));
    return () => { cancelled = true; };
  }, []);
  const { availablePlayers, diagnosticSamples, accuracyTrend, motifsReady, errorsReady, themesProgress, themeItems, motifs, openingStats, costlyOpening, openingCost, endgameStats, costlyEndgame, repertoireLines, theoryExitStat, theoryExit, flaws, diagnosis, latestItems, offeredItems, openingItems, endgameItems, theoryExitItems, exitKeys, trainableThemes, themesByKey, due, flawKeys } = useTrainingAnalysis({ trainingData, stage, followedPlayer, stats, adaptive, openingTable, mateLimit });
  const items = due;
  // Diagnosis weak point no. 1, with the number of positions in the queue that work on it.
  const topWeakness = diagnosis.weaknesses[0] ?? null;
  // The training notification names this weak point (only when the Diagnosis is reliable).
  const reminderWeakness = diagnosis.status === "ok" ? topWeakness?.title ?? null : null;
  useEffect(() => { if (diagnosis.analyzedGames > 0) rememberReminderWeakness(reminderWeakness); }, [reminderWeakness, diagnosis.analyzedGames]);
  const topWeaknessCount = topWeakness ?items.filter((item) => hasTheme(themesByKey, item, topWeakness.id)).length : 0;
  // Tapping the notification: session as soon as the exercises are ready (targeted at the weak point if one was named; 30 s at most, then the request expires).
  const handledRequest = useRef(0);
  useEffect(() => {
    if (!sessionRequest || sessionRequest.at === handledRequest.current) return;
    if (sessionActive || Date.now() - sessionRequest.at > 30_000) { handledRequest.current = sessionRequest.at; return; }
    if (sessionRequest.focus === "weakness" && topWeakness && topWeaknessCount) { handledRequest.current = sessionRequest.at; startSession(topWeakness.id); return; }
    // Text without a weak point: session over the whole queue, once it is loaded.
    if (sessionRequest.focus === "any" && items.length) { handledRequest.current = sessionRequest.at; startSession(); }
  });
  const focusCounts = useMemo(
    () => new Map(FOCUS_SESSIONS.map(({ id }) => [id, items.filter((item) => hasTheme(themesByKey, item, id)).length])),
    [items, themesByKey],
  );
  const sessionMove = sessionActive ? sessionItems[sessionIndex]?.move ?? null : null;
  const activeMove = detour ?? sessionMove ?? selected;
  // Problem bank, loaded at the first exercise: the “Replay” of a finished puzzle session draws from it.
  const [puzzleBank, setPuzzleBank] = useState<Puzzle[] | null>(null);
  const hasExercise = Boolean(activeMove);
  // The start buttons of the “Ateliers” hub also draw from the bank: it is loaded as soon as a workshop is entered.
  const inAtelier = isAtelier(inspectorTab);
  useEffect(() => {
    if ((!hasExercise && !inAtelier) || puzzleBank) return;
    let cancelled = false;
    loadPuzzles().then((list) => { if (!cancelled) setPuzzleBank(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, [hasExercise, inAtelier, puzzleBank]);
  const [endgameBank, setEndgameBank] = useState<EndgameDrill[] | null>(null);
  useEffect(() => {
    if (!inAtelier || endgameBank) return;
    let cancelled = false;
    loadEndgames().then((list) => { if (!cancelled) setEndgameBank(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, [inAtelier, endgameBank]);
  // Phone: as soon as an exercise or a session (Traps) is started, going back goes through the bottom bar (like Games).
  const mobile = useIsMobile();
  const [trainerBack, setTrainerBack] = useState<{ label: string; go: () => void } | null>(null);
  /** Evaluation of the position displayed during a traps session (null: outside a session, bar hidden). */
  /** “Openings” workshop (theory against Stockfish): `learnFocus` is the opening sent by the Diagnosis. */
  const [learnFocus, setLearnFocus] = useState<{ opening: string; color: "w" | "b"; at: number } | null>(null);
  const learning = inspectorTab === "traps" || inspectorTab === "openings";
  /** Time trial in progress: the Problems tab takes the board, like the traps. */
  const [timedRun, setTimedRun] = useState(false);
  useEffect(() => { if (inspectorTab !== "puzzles") setTimedRun(false); }, [inspectorTab]);
  /** An opening, a trap or a “My favourites” series is being played: it takes the board, the home card otherwise. */
  const [learningRun, setLearningRun] = useState(false);
  /** The hub's Openings / Traps buttons start a series straight away: the workshop takes the request when it opens. */
  const [autoStart, setAutoStart] = useState<Scope | null>(null);
  const autoStarted = useCallback(() => setAutoStart(null), []);
  const dailyPuzzle = useDailyPuzzle(sessionActive);
  const backGoRef = useRef(() => {});
  backGoRef.current = detour ? () => setDetour(null)
    : sessionMove ? quitSession
    : selected ? () => { setSelected(null); refresh(); }
    : () => {};
  const backLabel = activeMove ? (detour ? L("Exercice", "Exercise") : sessionMove ? L("Séance", "Session") : L("Exercices", "Exercises")) : null;
  const backActive = backLabel ?? trainerBack?.label ?? null;
  useEffect(() => {
    if (!onBackChange) return;
    if (!active || !backActive) { onBackChange(null); return; }
    onBackChange({ label: backActive, go: () => (backLabel ? backGoRef.current() : trainerBack?.go()) });
  }, [active, backActive, backLabel, trainerBack, onBackChange]);
  useEffect(() => () => onBackChange?.(null), [onBackChange]);
  // Phone back button (APK and installed web app): same as the Back arrow.
  useBackToClose(() => (backLabel ? backGoRef.current() : trainerBack?.go()), active && Boolean(backActive));
  // An exercise that opens starts again from the top: on phone, the scrolling of the previous list would hide Galahad, above the board.
  useEffect(() => { if (activeMove) centerRef.current?.scrollTo(0, 0); }, [activeMove]);

  const exerciseContext = useMemo(
    () => exerciseContextFor(activeMove, { latestItems, themesByKey, openingTable, motifs: motifsReady ? motifs : undefined }),
    [activeMove, latestItems, themesByKey, openingTable, motifs, motifsReady],
  );


  // Next exercise on the same theme (outside a session): preferably due or never worked, close to the current level.
  const nextSameThemeMove = useMemo(() => {
    const themeId = exerciseContext?.theme?.id as WeaknessId | undefined;
    if (!activeMove || !themeId) return null;
    const currentKey = positionKey(activeMove);
    const now = Date.now();
    const candidates = offeredItems.filter(
      (item) => item.move && positionKey(item.move) !== currentKey && themesByKey.get(positionKey(item.move))?.includes(themeId),
    );
    return candidates.sort((first, second) => preference(first, now) - preference(second, now))[0]?.move ?? null;
  }, [activeMove, exerciseContext, offeredItems, themesByKey, puzzleState]);
  const rate = stats.attempts ? Math.round(stats.successes / stats.attempts * 100) : 0;
  const now = new Date();
  const week = weekDays(sessions, now);
  const today = dayKey(now);
  const weeks = useMemo(() => pastWeeks(sessions), [sessions, today]);
  const [recapSeen, setRecapSeen] = useState(readRecapSeen);
  const [cupSeen, setCupSeen] = useState(readCupSeen);
  const streak = activeStreak(sessions, now);
  const dayPositions = todayPositions(sessions, now);

  // On returning to the tab: rereads the analyses and statistics modified in the meantime.
  // Not on mount: the data was just read, rereading it would recompute everything a second time.
  /** Last answer of the session: the duration stops there, not at the click on “Suivant”, which may come well after. */
  const lastAnswerAt = useRef<number | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (active) refresh();
  }, [active]);
  // An analysis launched from here ends while the tab is shown: its exercises appear without leaving it.
  useEffect(() => { if (active && !analysisBusy) refresh(); }, [analysisBusy]);
  // Openings, traps and the time trial record their work themselves: the streak follows at once.
  useEffect(() => subscribePractice((firstToday) => { setSessions(readSessions()); if (firstToday) resyncTrainingReminder(); }), []);
  // Unchanged states keep their reference: returning to the tab does not rerun all the calculations.
  function refresh() {
    setFollowedPlayer(getDefaultPlayer());
    setStats((previous) => keepIfSame(previous, readStats()));
    setSessions((previous) => keepIfSame(previous, readSessions()));
    setTrainingData((previous) => { const next = readTrainingData(); return previous !== NO_DATA && sameTrainingData(previous, next) ? previous : next; });
    setAdaptive((previous) => keepIfSame(previous, loadAdaptive()));
    setPuzzleState((previous) => keepIfSame(previous, loadPuzzleState()));
  }
  function persistSession(status: "completed" | "abandoned", completed: number, progress = sessionProgress) {
    if (!sessionStartedAt) return null;
    const segmentStartedAt = new Date(segmentStart.current).toISOString();
    const ended = sessionEnd(status, segmentStartedAt, lastAnswerAt.current, new Date());
    // Saved at each answer (“abandoned”) then at the end: same identifier, so one record; the total stays the original one.
    const record: SessionRecord = { id: sessionId, startedAt: sessionStartedAt, completedAt: ended.toISOString(), status, planned: sessionOffset + sessionItems.length, completed, attempts: progress.attempts, successes: progress.successes, ...(sessionFlaw ? { flaw: sessionFlaw, held: progress.held } : {}), durationSeconds: priorSeconds.current + Math.max(0, Math.round((ended.getTime() - segmentStart.current) / 1000)) };
    setSessions(saveSession(record));
    resyncTrainingReminder();
    setSessionFinished(status === "completed" ? record : null);
    return record;
  }
  /** The remaining exercises of the interrupted session, those no longer in the queue being discarded. */
  const pausedItems = useMemo(() => {
    if (!paused) return [];
    const byKey = new Map(latestItems.flatMap((item) => (item.move ? [[positionKey(item.move), item] as const] : [])));
    return paused.keys.flatMap((key, place): SessionItem[] => {
      const item = place >= paused.index ? byKey.get(key) : undefined;
      return item ? [paused.retries?.includes(place) ? { ...item, retry: true } : item] : [];
    });
  }, [paused, latestItems]);
  /** Opens a session on these exercises: progress at zero, first exercise displayed; `resume` continues an interrupted session. */
  function beginSession(sessionItems: SessionItem[], flaw: string | null = null, startedAt = new Date().toISOString(), resume?: Omit<PausedSession, "keys" | "flaw">) {
    const offset = resume ? (resume.offset ?? 0) + resume.index : 0;
    setSessionItems(sessionItems); setSessionIndex(0); setSessionOffset(offset); setSessionFlaw(flaw);
    setSessionProgress(resume?.progress ?? { attempts: 0, successes: 0, held: 0, completed: offset });
    setSessionId(resume?.id ?? `${Date.parse(startedAt)}-${Math.random().toString(36).slice(2, 8)}`);
    priorSeconds.current = resume?.seconds ?? 0; segmentStart.current = Date.now();
    lastAnswerAt.current = null;
    answeredIndex.current = null;
    setMedalSession(null);
    setSessionStartedAt(resume?.startedAt ?? startedAt); setSessionActive(true); setSessionDaily(false); setSessionBank(false); setWorkshopKind(null); setSessionFinished(null); setSelected(null);
    setSessionName(resume?.name ?? null);
    showExercise();
  }
  // Resumes at the exercise where we stopped, with the counter, the score and the total of the original session.
  function resumeSession() {
    if (!paused || !pausedItems.length) return;
    setAdaptive(loadAdaptive());
    beginSession(pausedItems, paused.flaw, undefined, paused);
  }
  /** Draws the session after a paint: the button shows it was pressed while the selection and the first exercise are built. */
  function startSessionAfterPaint() {
    if (starting) return;
    setStarting(true);
    requestAnimationFrame(() => setTimeout(() => { setStarting(false); startSession(); }, 0));
  }
  function startSession(only?: WeaknessId) {
    launchSession(items.filter((item) => !only || hasTheme(themesByKey, item, only)), undefined, undefined, only ? WEAKNESS_META[only]?.title : undefined);
  }
  // The whole queue, not only the due reviews: the flaw is worked on when you decide.
  function startOpeningSession() {
    launchSession(openingItems, costlyOpening ? openingName(costlyOpening.opening) : undefined, exitKeys);
  }
  function startEndgameSession() {
    launchSession(endgameItems, costlyEndgame?.label);
  }
  function startTheoryExitSession() {
    launchSession(theoryExitItems, theoryExitStat ? `${openingName(theoryExitStat.opening)} · ${L("sortie de théorie", "leaving theory")}` : undefined);
  }
  function startFlawSession() {
    launchSession(offeredItems.filter((item) => item.move && flawKeys.has(positionKey(item.move))), flaws[0]?.label);
  }
  function levelOfItem(item: PracticeItem) {
    const move = item.move as ReviewMove;
    return difficultyOf({ classification: move.classification, cpLoss: move.cpLoss, missedMate: item.classification === "missed-mate" });
  }
  // Preferably due or never worked, then close to the current level.
  function preference(item: PracticeItem, now: number) {
    return (!item.attempted || isDue(item.dueAt ? { dueAt: item.dueAt } : null, now) ? 0 : 10) + Math.abs(levelOfItem(item) - sessionLevel(puzzleState));
  }
  function openOne(move: ReviewMove) {
    if (sessionActive) setDetour(move);
    else setSelected(move);
    showExercise();
  }
  /** Number of positions left in an interrupted session. */
  const leftIn = (slot: "games" | WorkshopKind) => {
    if (slot === "games") return pausedItems.length;
    const session = workshops[slot];
    return session ? session.moves.length - session.index : 0;
  };
  function dropPaused(slot: "games" | WorkshopKind) {
    if (slot === "games") { clearPausedSession(); setPaused(null); }
    else { clearPausedWorkshop(slot); setWorkshops((current) => ({ ...current, [slot]: null })); }
  }
  /** A paused session would be overwritten by this launch: we ask for confirmation first (returns true if the launch is waiting). */
  function askReplacePaused(slot: "games" | WorkshopKind, start: () => void) {
    if (sessionActive || !leftIn(slot)) return false;
    setPendingStart({ slot, start });
    return true;
  }
  function confirmReplacePaused() {
    if (!pendingStart) return;
    const { slot, start } = pendingStart;
    setPendingStart(null);
    // The medals of the abandoned session come first, then the new one starts.
    if (abandonSession(slot)) setAfterMedals({ start });
    else start();
  }
  /** Drops the interrupted session; true when it leaves medals to present. */
  function abandonSession(slot: "games" | WorkshopKind) {
    const id = slot === "games" ? undefined : workshops[slot]?.id;
    dropPaused(slot);
    const earned = pendingMedals().some((award) => medalSlot(award.id) === slot);
    if (earned) setMedalSession(sessions.find((session) => session.id === id) ?? null);
    return earned;
  }
  function launchSession(source: PracticeItem[], flaw?: string, leadKeys?: Set<string>, name?: string, theme?: TacticThemeId, confirmed = false) {
    if (sessionActive) return;
    if (!confirmed && askReplacePaused("games", () => launchSession(source, flaw, leadKeys, name, theme, true))) return;
    const pool = source.filter((item) => item.move);
    if (!pool.length) return;
    // Adaptive selection: due reviews first, then the level of the medal, a little easier and a little harder.
    const freshAdaptive = loadAdaptive();
    // The missed signals, then Galahad's least successful question: their positions come first in each level.
    const reading = loadThreatReading();
    const missed = missedSignals(reading.log);
    const weakAnswer = weakestAnswer(reading);
    const { picks } = buildAdaptiveSession(
      pool.map((item) => ({
        item,
        key: positionKey(item.move as ReviewMove),
        difficulty: levelOfItem(item),
        attempted: Boolean(item.attempted),
        dueAt: item.dueAt ?? null,
        // Getters: reading the board takes time, only the positions the draw examines pay it.
        get habit() { return weakAnswer !== null && trainsAnswerKind(item.move as ReviewMove, weakAnswer); },
        get missed() { return missed.size > 0 && showsSignal(item.move as ReviewMove, missed); },
      })),
      sessionLevel(loadPuzzleState(), theme),
      Date.now(),
      10,
      Math.random,
    );
    const picked = picks.map((candidate) => candidate.item);
    // Positions to put first (out of theory) come first, even if the adaptive selection had not kept them.
    const lead = pool.filter((item) => leadKeys?.has(positionKey(item.move as ReviewMove)));
    const chosen = [...lead, ...picked.filter((item) => !lead.includes(item))].slice(0, Math.max(10, picked.length));
    setAdaptive(freshAdaptive);
    beginSession(chosen, flaw ?? null);
    setSessionName(name ?? null);
  }
  /** Session of problems or endgames: the selection (reviews, level, theme) is already done by the bank. */
  function launchBankSession(moves: ReviewMove[], classification: "puzzle" | "endgame" | "repertoire", daily = false, name?: string, confirmed = false) {
    if (!moves.length) return;
    const kind = daily || classification === "repertoire" ? null : classification;
    if (!confirmed && kind && askReplacePaused(kind, () => launchBankSession(moves, classification, daily, name, true))) return;
    const date = new Date().toISOString();
    beginSession(moves.map((move) => ({ ply: move.ply, classification, accepted: false, date, move })), null, date);
    setSessionDaily(daily);
    setSessionName(name ?? null);
    setSessionBank(true);
    setWorkshopKind(kind);
  }
  function resumeWorkshop(kind: WorkshopKind) {
    const session = workshops[kind];
    if (!session) return;
    const { moves, index, retries } = session;
    const date = new Date().toISOString();
    beginSession(moves.slice(index).map((move, place) => ({ ply: move.ply, classification: kind, accepted: false, date, move, retry: retries?.includes(index + place) })), null, date, session);
    setSessionBank(true);
    setWorkshopKind(kind);
  }
  function closeSessionExercise() {
    refresh();
    const completed = sessionProgress.completed + 1;
    setSessionProgress((current) => ({ ...current, completed }));
    if (sessionIndex + 1 < sessionItems.length) setSessionIndex((index) => index + 1);
    else {
      persistSession("completed", completed);
      // Only the finished session is erased: the interrupted one of the other family stays.
      if (workshopKind) clearPausedWorkshop(workshopKind);
      else if (!sessionBank) clearPausedSession();
      if (workshopKind === "endgame") countEndgames();
      setWorkshops(loadWorkshops());
      setSessionActive(false);
    }
  }
  // Each answer is saved at once: it counts for the day even if the session is quit, or the app closed.
  function recordAnswer(accepted: boolean, firstTry?: boolean) {
    lastAnswerAt.current = Date.now();
    answeredIndex.current = sessionIndex;
    const next = { ...sessionProgress, attempts: sessionProgress.attempts + 1, successes: sessionProgress.successes + (accepted ? 1 : 0), held: sessionProgress.held + (firstTry ? 1 : 0) };
    setSessionProgress(next);
    persistSession("abandoned", next.completed + 1, next);
  }
  /** A position failed, or found with two hints, comes back a few exercises later; the counter's total follows. */
  const bringBack = () => setSessionItems((current) => withRetry(current, sessionIndex));
  /** The second try counts as an exercise done, not in the score. */
  function recordRetry() {
    lastAnswerAt.current = Date.now();
    answeredIndex.current = sessionIndex;
    // New reference: the interrupted session is saved with this exercise done.
    setSessionProgress({ ...sessionProgress });
    persistSession("abandoned", sessionProgress.completed + 1);
  }
  function quitSession() {
    setDetour(null);
    // Leaving after answering the last exercise ends the session: there is nothing left to resume.
    if (answeredIndex.current === sessionIndex && sessionIndex + 1 >= sessionItems.length) { closeSessionExercise(); return; }
    setSessionActive(false); setSessionItems([]); setWorkshops(loadWorkshops()); refresh();
  }

  /** Same three zones as the workshops: what is worked on, one detail that gives nothing away, and the count (session strip). */
  function sessionHeading() {
    if (!sessionMove) return undefined;
    const { puzzle, endgame, repertoire } = sessionMove;
    const family = puzzle ? L("Problèmes", "Puzzles")
      : endgame ? ENDGAME_FAMILIES.find((entry) => entry.id === endgame.family)?.label ?? L("Finales", "Endgames")
      : repertoire ? L("Répertoire", "Repertoire")
      : L("Mes erreurs", "My mistakes");
    return {
      title: sessionDaily ? L("Problème du jour", "Problem of the day") : sessionName ?? sessionFlaw ?? family,
      subtitle: sessionItems[sessionIndex]?.retry ? L("Deuxième essai", "Second try")
        : puzzle ? `${L("Difficulté", "Difficulty")} ${puzzle.rating}`
        : endgame ? `${L("Objectif : ", "Goal: ")}${ENDGAME_GOAL_LABELS[endgame.goal].toLowerCase()}`
        : undefined,
    };
  }

  /** The diagnosis, under the figures of the Progress tab: its priority is the only “weak point” of the screen. */
  const diagnosisPanel = () => <DiagnosticPanel
      diagnosis={diagnosis}
      busy={sessionActive}
      openingCost={openingCost}
      theoryExit={theoryExit}
      endgameCost={costlyEndgame ? endgameCostLine(costlyEndgame) : null}
      trainCount={topWeaknessCount}
      onTrain={startSession}
      onOpenMove={(move) => { setSelected(move); showExercise(); }}
      views={[
        { id: "openings", label: L("Ouvertures", "Openings"), content: <OpeningStats stats={openingStats} onLearn={sessionActive ? undefined : (stat) => { setLearnFocus({ opening: stat.opening, color: stat.color, at: Date.now() }); setInspectorTab("openings"); }} theoryExit={theoryExit ? { line: theoryExit, positions: theoryExitItems.length, onTrain: sessionActive ? undefined : startTheoryExitSession } : null} training={costlyOpening ? { stat: costlyOpening, positions: openingItems.length, onTrain: sessionActive ? undefined : startOpeningSession } : null} /> },
        ...(endgameStats.length > 0 ? [{ id: "endgames", label: L("Finales", "Endgames"), content: <EndgameStats stats={endgameStats} training={costlyEndgame ? { stat: costlyEndgame, positions: endgameItems.length, onTrain: sessionActive ? undefined : startEndgameSession } : null} /> }] : []),
        ...(motifsReady ? [{ id: "themes", label: L("Thèmes", "Themes"), content: <MotifStats {...motifs} trainable={trainableThemes} onTrain={sessionActive ? undefined : (id) => { setFocusTheme(id); setInspectorTab("themes"); }} /> }] : []),
        ...(flaws.length > 0 ? [{ id: "mistakes", label: L("Erreurs", "Mistakes"), content: <FlawStats stats={flaws} total={diagnosticSamples.length} positions={flawKeys.size} onTrain={sessionActive ? undefined : startFlawSession} /> }] : []),
      ]}
    />;

  function renderInspector(exerciseContent: ReactNode) {
    // With no exercise running, we land back on the tab it was launched from.
    const shownTab = !activeMove && inspectorTab === "exercise" ? exerciseOrigin.current : inspectorTab;
    let tabContent: ReactNode;
    if (shownTab === "exercise") {
      tabContent = exerciseContent;
    } else if (shownTab === "progress") {
      tabContent = <TrainingProgressPanel stats={stats} rate={rate} dueCount={due.length} dayPositions={dayPositions} week={week} weeks={weeks} streak={streak} showWeek={mobile} accuracyTrend={accuracyTrend} onOpenGame={onOpenGame}>
        {diagnosis.analyzedGames > 0 && diagnosisPanel()}
      </TrainingProgressPanel>;
    } else if (shownTab === "themes") {
      // Before the end of the calculation, the positions already done are listed (sessions wait, the lists are incomplete).
      const waiting = <p className="training-footnote" role="status">{L("Calcul des thèmes de tes erreurs…", "Working out the themes of your mistakes…")}{themesProgress > 0 ? ` ${themesProgress} %` : ""}</p>;
      tabContent = errorsReady || themeItems.length > 0
        ? <>
          {!errorsReady && waiting}
          <ThemeExercises key={focusTheme ?? ""} initialTheme={focusTheme} items={themeItems} medals={puzzleState.themes} busy={sessionActive || !errorsReady} onStart={(list, name, theme) => launchSession(list, undefined, undefined, name, theme)} onOpen={openOne} />
        </>
        : waiting;
    } else if (shownTab === "puzzles") {
      tabContent = <PuzzleTrainer busy={sessionActive} onStart={(moves, name) => launchBankSession(moves, "puzzle", false, name)} stage={calcStage} onBack={setTrainerBack} timed={timedRun} onTimedChange={setTimedRun} shortcuts={mobile ? dailyRushButtons() : undefined} resume={panelResume("puzzle")} />;
    } else if (shownTab === "finales") {
      tabContent = <EndgameTrainer busy={sessionActive} onStart={(moves) => launchBankSession(moves, "endgame")} resume={panelResume("endgame")} />;
    } else if (shownTab === "openings") {
      tabContent = <>
        {/* Your own lines, above the theory: folded, and gone while an opening or a drill is open. */}
        {!trainerBack && !learningRun && <details className="repertoire-fold">
          <summary><BookMarked size={16} aria-hidden="true" />{t("rep.title")}{repertoireLines.length > 0 && <small>{repertoireLines.length}</small>}</summary>
          <RepertoireTrainer lines={repertoireLines} busy={sessionActive} onStart={(moves) => launchBankSession(moves, "repertoire")} noPlayer={!followedPlayer} />
        </details>}
        <OpeningLearner stage={calcStage} busy={Boolean(activeMove)} focus={learnFocus} autoStart={autoStart && autoStart !== "traps" ? autoStart : null} onStarted={autoStarted} onBack={setTrainerBack} onRunChange={setLearningRun} />
      </>;
    } else if (shownTab === "traps") {
      tabContent = <TrapTrainer stage={calcStage} busy={Boolean(activeMove)} autoStart={autoStart === "traps"} onStarted={autoStarted} onBack={setTrainerBack} onRunChange={setLearningRun} />;
    }

    const group = isAtelier(shownTab) ? { label: t("training.tabWorkshops"), entries: ATELIERS } : isBilan(shownTab) ? { label: t("training.tabReview"), entries: BILAN } : null;
    if (group) {
      tabContent = <>
        <SegmentedControl className="atelier-switch" label={group.label} value={shownTab} onChange={selectTab} options={group.entries.map((entry) => ({ value: entry.id, label: t(`training.tab.${entry.id}`) }))} />
        {compactHome && !activeMove && shownTab === "progress" && <div className="training-home-compact">
          {needsGames && <p className="training-empty-note">{gamesExplanation()}</p>}
          {wrongPseudo && <p className="training-empty-note" role="status">{wrongPseudoExplanation()}</p>}
          {needsGames || needsPseudo ? firstStepActions() : homeActions()}
        </div>}
        {tabContent}
      </>;
    }

    return <aside className={`training-inspector${activeMove || trainerBack ? " is-focused" : ""}`}>
      {/* An exercise on screen takes the whole panel: no tab for it (it would appear and vanish with the session), the session strip below carries the count. */}
      {!(activeMove && shownTab === "exercise") && <InspectorTabs label={t("training.tabsLabel")} value={isAtelier(shownTab) ? lastAtelier : isBilan(shownTab) ? lastBilan : shownTab} onChange={selectTab} tabs={[
        { id: lastBilan, label: t("training.tabReview") },
        { id: lastAtelier, label: t("training.tabWorkshops") },
      ]} />}
      {!activeMove && sessionActive && shownTab !== "puzzles" && shownTab !== "finales" && shownTab !== "traps" && (shownTab !== "openings" || sessionItems[0]?.classification === "repertoire") && <div className="training-toolbar">
        <button className="ghost-button" type="button" onClick={quitSession}><X size={16} aria-hidden="true" />{t("training.quit")}</button>
      </div>}
      {sessionActive && <SessionStrip wording={L("Exercice ", "Exercise ")} now={sessionOffset + sessionIndex + 1} total={sessionOffset + sessionItems.length} />}
      <div className="inspector-session-slot" ref={setStripSlot} />
      <div className="inspector-tab-content training-inspector-content" role="tabpanel"><SessionStripSlot.Provider value={stripSlot}><DrillPlayerSlots.Provider value={playerSlots}>{tabContent}</DrillPlayerSlots.Provider></SessionStripSlot.Provider></div>
    </aside>;
  }

  // The workshops (Problems, Endgames, Traps) do not come from your games: the home board then does not offer a mistakes session.
  // Once an exercise is quit or finished, the card follows the tab it was launched from, like the panel on the right.
  const fromGames = !isAtelier(inspectorTab === "exercise" ? exerciseOrigin.current : inspectorTab);
  // Phone: no large card above the tabs; the start buttons sit under them, in the panel.
  const compactHome = mobile && fromGames;
  // First steps: without analysed games we offer the import; without a username, or with one that is in none of them, we ask for it here rather than in the Settings.
  const needsGames = fromGames && availablePlayers.length === 0;
  const unmatched = availablePlayers.every((name) => resolvePlayerColor(name, "", "") === null);
  const needsPseudo = fromGames && availablePlayers.length > 0 && (!followedPlayer || unmatched);
  // The sample game's side is not a username the user typed: they are simply asked who they are.
  const wrongPseudo = needsPseudo && Boolean(followedPlayer) && followedPlayer !== SAMPLE_PLAYER;
  // Large screen: the hub opens on the week and the streak, on every tab, with the first step (import, username) under them.
  // Only a player who has not done any exercise yet gets the plain welcome message.
  const streakHub = !mobile && (!(needsGames || needsPseudo) || sessions.some((record) => record.completed > 0));
  const wrongPseudoExplanation = () => L(`“${followedPlayer}” n’apparaît dans aucune de tes parties analysées. Corrige ton pseudo : tes erreurs deviendront des exercices.`, `“${followedPlayer}” is in none of your analysed games. Correct your username: your mistakes will then become exercises.`);
  // Imported games waiting for an analysis: that is the step to offer, not another import. The latest ones, enough for a diagnosis.
  const toAnalyze = needsGames && onAnalyzeGames ? [...trainingData.games].sort((a, b) => b.date.localeCompare(a.date)).slice(0, FIRST_ANALYSIS_GAMES) : [];
  const gamesExplanation = () => toAnalyze.length
    ? L(`Parties importées : ${trainingData.games.length}. Lance leur analyse : elle repère tes erreurs et en fait des exercices.`, `Imported games: ${trainingData.games.length}. Analyse them: the analysis spots your mistakes and turns them into exercises.`)
    : L("Ici, les exercices viennent de tes propres parties : importe une partie (PGN), l’analyse repère tes erreurs et en fait des exercices.", "Exercises here come from your own games: import a game (PGN), the analysis spots your mistakes and turns them into exercises.");
  function savePseudo(name: string) { setDefaultPlayer(name); refresh(); }
  function firstStepActions() {
    if (needsPseudo) return <PlayerPrompt players={availablePlayers} onSave={savePseudo} />;
    return <>
      <div className="training-empty-actions">
        {toAnalyze.length > 0
          ? <button type="button" className="primary-button" disabled={analysisBusy} onClick={() => onAnalyzeGames?.(toAnalyze)}><ScanSearch size={16} aria-hidden="true" />{analysisBusy ? L("Analyse en cours…", "Analysing…")
            : toAnalyze.length === 1 ? L("Analyser ma partie", "Analyse my game") : trainingData.games.length > toAnalyze.length ? L(`Analyser mes ${toAnalyze.length} dernières parties`, `Analyse my last ${toAnalyze.length} games`) : L(`Analyser mes ${toAnalyze.length} parties`, `Analyse my ${toAnalyze.length} games`)}</button>
          : onImport && <button type="button" className="primary-button" title={L("Importer une partie", "Import a game")} onClick={onImport}><Download size={16} aria-hidden="true" />{L("Importer une partie", "Import a game")}</button>}
      </div>
      {/* The workshops need no game: offered right away so the tab is never a dead end. */}
      <p className="training-empty-note">{toAnalyze.length ? L("Sans attendre, ces ateliers se passent de tes parties :", "No need to wait, these workshops do without your games:") : L("Pas de partie ? Ces ateliers n’en ont pas besoin :", "No game? These workshops do not need one:")}</p>
      <div className="training-empty-actions training-empty-workshops">
        <button type="button" className="secondary-button" title={L("Essayer les problèmes", "Try the puzzles")} onClick={() => { void loadPuzzles().then((bank) => { const moves = puzzleMoves(bank); if (moves.length) launchBankSession(moves, "puzzle"); }).catch(() => {}); }}><PuzzleIcon size={16} aria-hidden="true" />{L("Problèmes", "Puzzles")} · {PUZZLE_SESSION_SIZE}</button>
        {trapsButton()}
        {myTrainingButton()}
      </div>
    </>;
  }
  function abandonPaused() { if (confirmAbandon) abandonSession(confirmAbandon); setConfirmAbandon(null); }
  /** Resume / abandon of an interrupted session, the same everywhere; `label` names the session where several can be resumed. */
  function resumeRow(slot: "games" | WorkshopKind, label = L("Reprendre", "Resume"), className = "primary-button") {
    const session = slot === "games" ? paused : workshops[slot];
    if (sessionActive || !session || !leftIn(slot)) return null;
    const total = "moves" in session ? session.moves.length : session.keys.length;
    const done = session.offset ?? 0;
    return <div className="training-home-actions">
      <button type="button" className={className} title={`${L("Reprendre la séance", "Resume the session")} · ${L(`${leftIn(slot)} position(s) restante(s)`, `${leftIn(slot)} position(s) left`)}`} onClick={slot === "games" ? resumeSession : () => resumeWorkshop(slot)}><Play size={16} aria-hidden="true" />{label} · {done + session.index + 1}/{done + total}</button>
      <button type="button" className="ghost-button" onClick={() => setConfirmAbandon(slot)}>{t("training.abandon")}</button>
    </div>;
  }
  /** What takes the place of “Mixed session” in a workshop’s panel. A large screen launches and resumes from the central card: nothing here, to avoid doubles. */
  const panelResume = (kind: WorkshopKind) => {
    if (!mobile) return <></>;
    const row = resumeRow(kind);
    return row && <div className="training-resume-panel">{row}</div>;
  };
  function homeActions() {
    // An interrupted session comes first (resume / abandon); the other launches stay offered, but would replace it: confirmation.
    const resuming = !sessionActive && pausedItems.length > 0;
    const actions = <>
      {resumeRow("games")}
      {/* Resuming replaces “Mes erreurs”: both would launch the same queue. */}
      {!resuming && items.length > 0 && <div className="training-home-actions is-main">
        <button type="button" className="primary-button" onClick={startSessionAfterPaint} disabled={sessionActive} aria-busy={starting}>{starting ? <span className="button-spinner" aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{t("training.start", { count: Math.min(items.length, 10) })}</button>
      </div>}
      <div className="training-focus-sessions">
        {FOCUS_SESSIONS.filter(({ id }) => (focusCounts.get(id) ?? 0) > 0).map(({ id }) => {
          const Icon = FOCUS_ICON[id] ?? Target;
          return <button key={id} type="button" className="secondary-button" onClick={() => startSession(id)} disabled={!focusCounts.get(id) || sessionActive}><Icon size={16} aria-hidden="true" />{t(`training.focus.${id}`)}{"\u00a0·\u00a0"}{focusCounts.get(id)}</button>;
        })}
        {repertoireLines.length > 0 && <button type="button" className="secondary-button" title={L("Rejouer de mémoire tes propres coups d’ouverture", "Replay your own opening moves from memory")} disabled={sessionActive}
          onClick={() => { const moves = pickRepertoire(repertoireLines, loadRepertoireState(), {}).flatMap((line) => repertoireToMove(line) ?? []); if (moves.length) launchBankSession(moves, "repertoire"); }}>
          <BookMarked size={16} aria-hidden="true" />{L("Séance de répertoire", "Repertoire session")} · {Math.min(REPERTOIRE_SESSION_SIZE, repertoireLines.length)}
        </button>}
      </div>
    </>;
    return actions;
  }
  /** Problem of the day and Time trial: in the “Ateliers” hub, and on a phone in the Problems panel. */
  const dailyButton = (primary = false) => <DailyPuzzleButton primary={primary} daily={dailyPuzzle} busy={sessionActive} onLaunch={(move) => launchBankSession([move], "puzzle", true)} />;
  const rushButton = () => <PuzzleRushButton busy={sessionActive} onStart={() => { selectTab("puzzles"); setTimedRun(true); }} />;
  // Same order as the large-screen card (rush, then daily problem).
  const dailyRushButtons = () => <>{rushButton()}{dailyButton()}</>;
  const puzzleMoves = (bank = puzzleBank) => bank ? pickPuzzles(bank, loadPuzzleState(), { missed: missedSignals(loadThreatReading().log) }).flatMap((puzzle) => puzzleToMove(puzzle) ?? []) : [];
  const endgameMoves = () => endgameBank ? pickEndgames(endgameBank, loadEndgameState(), { family: null }).flatMap((drill) => endgameToMove(drill) ?? []) : [];
  /** “My favourites” (the favourite openings and traps): launched from the hub, offered only when there are favourites. */
  const myTrainingButton = (primary = false) => <FavoritesButton primary={primary} onStart={() => { selectTab("openings"); setAutoStart("mine"); }} />;
  const openingsButton = (primary = false) => <OpeningsButton primary={primary} onStart={() => { selectTab("openings"); setAutoStart("mine-openings"); }} />;
  const trapsButton = (primary = false) => <TrapsButton primary={primary} onStart={() => { selectTab("traps"); setAutoStart("traps"); }} />;
  /**
   * “Ateliers” hub, central card: it follows the workshop tab. The tab's own launch is the only primary button (centred, on top);
   * the launches that belong to another tab are left to that tab's own primary button. Shared by every tab: the problem of the day and the
   * time trial (attached to no tab); “My favourites” (openings and traps) on the two tabs they cover. “Ouvertures” leads with the favourite openings series (or “My favourites” when only traps are starred); with no favourite at all, the problem of the day leads there.
   */
  function atelierActions() {
    const launch = (moves: ReviewMove[], kind: "puzzle" | "endgame") => { if (moves.length) launchBankSession(moves, kind); };
    const tab: AtelierId = isAtelier(inspectorTab) ? inspectorTab : lastAtelier;
    const favorites = loadFavorites();
    let main: ReactNode = null;
    let others: ReactNode[] = [];
    if (tab === "puzzles") {
      main = leftIn("puzzle") > 0 && !sessionActive ? resumeRow("puzzle", L("Reprendre les problèmes", "Resume puzzles"))
        : <div className="training-home-actions is-main">
          <button type="button" className="primary-button" title={L("Séance mixte de problèmes tactiques", "Mixed session of tactical puzzles")} disabled={!puzzleBank || sessionActive}
            onClick={() => launch(puzzleMoves(), "puzzle")}><PuzzleIcon size={16} aria-hidden="true" />{L("Problèmes", "Puzzles")} · {PUZZLE_SESSION_SIZE}</button>
        </div>;
      others = [rushButton(), dailyButton()];
    } else if (tab === "finales") {
      main = leftIn("endgame") > 0 && !sessionActive ? resumeRow("endgame", L("Reprendre les finales", "Resume endgames"))
        : <div className="training-home-actions is-main">
          <button type="button" className="primary-button" title={L("Séance mixte de finales fondamentales", "Mixed session of fundamental endgames")} disabled={!endgameBank || sessionActive}
            onClick={() => launch(endgameMoves(), "endgame")}><Crown size={16} aria-hidden="true" />{L("Finales", "Endgames")} · {ENDGAME_SESSION_SIZE}</button>
        </div>;
      others = [rushButton(), dailyButton()];
    } else if (tab === "traps") {
      main = <div className="training-home-actions is-main">{trapsButton(true)}</div>;
      others = [myTrainingButton(), rushButton(), dailyButton()];
    } else if (favorites.openings.length > 0) {
      main = <div className="training-home-actions is-main">{openingsButton(true)}</div>;
      others = [...(favorites.traps.length > 0 ? [myTrainingButton()] : []), rushButton(), dailyButton()];
    } else if (favorites.traps.length > 0) {
      main = <div className="training-home-actions is-main">{myTrainingButton(true)}</div>;
      others = [rushButton(), dailyButton()];
    } else {
      main = <div className="training-home-actions is-main">{dailyButton(true)}</div>;
      others = [rushButton()];
    }
    return <>
      {main}
      {others.length > 0 && <div className="training-focus-sessions">{others.map((button, index) => <Fragment key={index}>{button}</Fragment>)}</div>}
    </>;
  }
  // Only on the resting screen: never over an exercise, a session's summary or another tab.
  const resting = active && !sessionActive && !activeMove && !sessionFinished;
  const recap = resting ? recapDue(weeks.at(-1), recapSeen) : null;
  // The cup is announced in the session's summary, otherwise on leaving the workshop where the day was completed.
  const newCup = cupWon(week, cupSeen);
  const cupAlone = resting && !recap && !learningRun && !timedRun ? newCup : null;
  // The medals wait for the end of their session: a paused one keeps them out of sight.
  const waitingMedals = useMemo(pendingMedals, [medalsChanged, puzzleState, sessionActive]);
  const dailyTheme = sessionDaily ? sessionItems[0]?.move?.puzzle?.theme : undefined;
  const newMedals = sessionActive || learningRun || timedRun ? [] : waitingMedals.filter(({ id }) => {
    const slot = medalSlot(id);
    return !slot || !workshops[slot] || id === dailyTheme;
  });
  // A session's medals replace its summary; the week's cup and the result of the problem of the day come before them.
  const summaryFirst = Boolean(newCup || (sessionFinished && sessionDaily));
  const showMedals = newMedals.length > 0 && active && !activeMove && !recap && !cupAlone && !(sessionFinished && summaryFirst);
  function closeMedals() {
    markMedalsShown(newMedals);
    setSessionFinished(null); setMedalSession(null); setAfterMedals(null);
    afterMedals?.start();
  }
  function closeSummary() {
    if (newCup && !dailyResult) setCupSeen(markCupSeen(week, newCup));
    if (newMedals.length > 0 && !dailyResult) setMedalSession(sessionFinished);
    setSessionFinished(null);
  }
  const seeMedals = newMedals.length > 1 ? L("Voir mes médailles", "See my medals") : L("Voir ma médaille", "See my medal");
  const comesBack = (slot: "games" | WorkshopKind) => {
    const left = slot === "puzzle" ? workshops.puzzle : null;
    return Boolean(left && puzzleState.open?.some(({ id }) => id === left.moves[left.index]?.puzzle?.id)) && <p>{t("training.puzzleComesBack")}</p>;
  };
  const habitRows = sessionFinished ? sessionHabits(loadThreatReading().log, Date.parse(sessionFinished.startedAt)) : [];
  // Galahad comments on the flaw worked on, then on the thinking habit that changed the most during the session.
  const sessionComment = [sessionFinished ? flawSessionVerdict(sessionFinished, sessions) : null, sessionHabitsComment(habitRows)].filter(Boolean).join(" ") || null;
  // Problem of the day: the summary gives the problem's result (reread from the tracking), not a session's.
  const dailyState = sessionFinished && sessionDaily ? loadDailyState() : null;
  const dailyResult = dailyState ? { solved: dailyStatus(dailyState, loadPuzzleState().log) === "solved" } : undefined;
  // Last exercise of the session (the problem of the day is a one-problem session): “Terminer”.
  const lastOfSession = sessionActive && !detour && sessionIndex >= sessionItems.length - 1;
  // During the step-by-step calculation, only the loader is mounted: the first full render happens once the data is ready.
  if (stage < LAST_STAGE) return <TrainingSkeleton />;
  return <OpenPositionContext.Provider value={onOpenPosition ?? null}><section ref={centerRef} className={`training-center${activeMove ? " is-exercising" : ""}`}>
    {confirmAbandon && (
      <ConfirmDialog title={t("training.abandonTitle")} confirmLabel={t("training.abandonConfirm")} onConfirm={abandonPaused} onCancel={() => setConfirmAbandon(null)}>
        <p>{t("training.abandonBody", { count: leftIn(confirmAbandon) })}</p>
        {comesBack(confirmAbandon)}
      </ConfirmDialog>
    )}
    {pendingStart && (
      <ConfirmDialog title={t("training.replaceTitle")} confirmLabel={t("training.replaceConfirm")} onConfirm={confirmReplacePaused} onCancel={() => setPendingStart(null)}>
        <p>{t("training.replaceBody", { count: leftIn(pendingStart.slot) })}</p>
        {comesBack(pendingStart.slot)}
      </ConfirmDialog>
    )}
    <div className="training-workspace">
      {activeMove
        ? <ExercisePanel
          visible={active}
          // The language is part of the key: the coach's messages (refused move, solution, hint) are already written in the language of the time, so the exercise restarts in the new one.
          key={`${language}-${detour ? "detour" : sessionActive ? "session" : "single"}-${sessionIndex}-${activeMove.ply}-${activeMove.fenBefore}`}
          move={activeMove}
          context={exerciseContext}
          onNextSameTheme={!sessionActive && !detour && nextSameThemeMove ? () => setSelected(nextSameThemeMove) : undefined}
          autoAdvance={sessionActive && !detour}
          sessionHeading={sessionActive && !detour ? sessionHeading() : undefined}
          finishesSession={lastOfSession}
          onClose={detour ? () => setDetour(null) : sessionActive ? closeSessionExercise : () => { setSelected(null); refresh(); }}
          onAttemptRecorded={sessionActive && !detour ? recordAnswer : undefined}
          onNeedsRetry={sessionActive && !detour ? bringBack : undefined}
          retry={sessionActive && !detour && sessionItems[sessionIndex]?.retry === true}
          onRetried={sessionActive && !detour ? recordRetry : undefined}
          renderInspectorContent={renderInspector}
        />
        : <section className="exercise-panel exercise-panel-workspace training-home review-layout highlights-mode" aria-label={inspectorTab === "traps" ? L("Pièges", "Traps") : inspectorTab === "openings" ? L("Ouvertures", "Openings") : fromGames ? L("Mon jeu", "My game") : L("Ateliers", "Workshops")}>
          <section className="game-review-highlights">
            {/* Same frame as an exercise board: switching from one tab to another moves neither the board nor the right-hand panel. */}
            <BoardWorkspace
              orientation="white"
              noEvalBar={learning}
              masked
              top={<div className="drill-player-slot" ref={setTopPlayerSlot} />}
              bottom={<div className="drill-player-slot" ref={setBottomPlayerSlot} />}
              panelLabel={inspectorTab === "traps" ? L("Plateau des pièges d’ouverture", "Opening traps board") : learning ? L("Plateau d’apprentissage des ouvertures", "Opening learning board") : L("Plateau d’entraînement", "Training board")}
              board={(learning && learningRun) || (inspectorTab === "puzzles" && timedRun)
                ? <div className="calc-stage-slot" ref={setCalcStage} />
                : <section className="training-board-empty" data-idle="true">
                  {streakHub ? <>
                    <StreakHeading week={week} dayPositions={dayPositions} />
                    {(needsGames || needsPseudo) && <p>{wrongPseudo ? wrongPseudoExplanation() : needsPseudo ? L("Donne ton pseudo : tes erreurs deviendront des exercices.", "Give your username: your mistakes will become exercises.") : L("Importe une partie : tes erreurs deviendront des exercices.", "Import a game: your mistakes will become exercises.")}</p>}
                  </> : <>
                  <span className="review-eyebrow">{fromGames ? L("MON JEU", "MY GAME") : L("ATELIERS", "WORKSHOPS")}</span>
                  <h2>{wrongPseudo ? L("Pseudo introuvable", "Username not found") : needsPseudo ? L("Qui es-tu dans tes parties ?", "Who are you in your games?") : needsGames ? L("Aucune partie analysée", "No analysed game") : fromGames ? L("Par quoi commencer ?", "Where to start?") : L("Choisis un exercice", "Choose an exercise")}</h2>
                  <p>{wrongPseudo ? wrongPseudoExplanation() : needsPseudo ? L("Ton pseudo permet d’attribuer les erreurs à ton camp : elles deviennent alors des exercices.", "Your username lets us attribute the mistakes to your side: they then become exercises.") : needsGames ? gamesExplanation() : fromGames ? (pausedItems.length > 0 ? L("Reprends ta séance en pause ou choisis un autre entraînement.", "Resume your paused session or pick another workout.") : L("Lance une séance sur tes erreurs ou choisis un autre entraînement.", "Start a session on your mistakes or pick another workout.")) : L("Ces exercices ne dépendent pas de tes parties.", "These exercises do not depend on your games.")}</p>
                  {!fromGames && <p className="training-daily-line" role="status">{dailyGoalLine(dayPositions, streak)}</p>}
                  </>}
                  {fromGames ? (needsPseudo || needsGames ? firstStepActions() : homeActions()) : atelierActions()}
                  {streakHub && <CupShelf weeks={weeks} />}
                </section>}
              inspector={renderInspector(null)}
            />
          </section>
        </section>}
    </div>
    {recap && <WeekRecapDialog week={recap} onClose={() => setRecapSeen(markRecapSeen(recap))} />}
    {cupAlone && <CupWonDialog cup={cupAlone} week={week} closeLabel={newMedals.length > 0 ? seeMedals : undefined} onClose={() => setCupSeen(markCupSeen(week, cupAlone))} />}
    {showMedals && <MedalWonDialog awards={newMedals} themes={puzzleState.themes} record={sessionFinished ?? medalSession} onClose={closeMedals} />}
    {sessionFinished && !activeMove && !showMedals && <SessionSummaryDialog record={sessionFinished} daily={dailyResult} cup={newCup} closeX={!dailyResult} onClose={closeSummary}>
      {dailyResult ? <div className="training-home-actions"><button type="button" className="primary-button" onClick={closeSummary}>{newMedals.length > 0 ? seeMedals : <><X size={16} aria-hidden="true" />{L("Fermer", "Close")}</>}</button></div> : <>
        {(newCup || !sessionBank) && <p className="training-daily-line" role="status">{newCup ? cupLine(week) : dailyGoalLine(dayPositions, streak)}</p>}
        {/* Galahad's comment already summarises the thinking habits: no extra table. */}

        {!sessionBank && sessionComment && <div className="coach-chat" role="log" aria-label={L("Commentaire de Galahad", "Galahad’s comment")}>
          <CoachBubble white={sessionItems[0]?.move?.color === "w"} mood="hint" speech={sessionComment}>
            <TypedText text={sessionComment} />
          </CoachBubble>
        </div>}
        {newMedals.length > 0 && <div className="training-home-actions"><button type="button" className="primary-button" onClick={closeSummary}>{seeMedals}</button></div>}
      </>}
    </SessionSummaryDialog>}
  </section></OpenPositionContext.Provider>;
}

/** Memoised: kept mounted behind the other tabs, it does not follow App's re-renders (every move in the Review). */
export default memo(TrainingCenter);
