import "../../styles/views/lazy.css";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { BookMarked, BookOpen, CalendarDays, CircleCheck, Crown, Download, Dumbbell, Play, Puzzle as PuzzleIcon, RotateCcw, Star, Target, Timer, X } from "lucide-react";
import TrapIcon from "../TrapIcon";
import type { ReviewMove } from "../../lib/types";
import ExercisePanel, { type ExerciseContext } from "./ExercisePanel";
import { getCapturedPieces } from "../../lib/captured";
import { clockAfterPlies, formatClock, inspectClocks } from "../../lib/clocks";
import DiagnosticPanel from "./DiagnosticPanel";
import InspectorTabs from "../InspectorTabs";
import { useIsMobile } from "../../lib/mobile";
import BoardWorkspace from "../review/BoardWorkspace";
import { DIFFICULTY_LABELS, assessLevel, buildAdaptiveSession, difficultyOf, isDue } from "../../lib/adaptive";
import { positionKey, readStats, readTrainingData, type PracticeItem, type PracticeStats, type TrainingData } from "../../lib/trainingQueue";
import { loadAdaptive } from "../../lib/adaptiveStore";
import { getDefaultPlayer, setDefaultPlayer } from "../../lib/defaultPlayer";
import { resolvePlayerColor } from "../../lib/diagnosticSamples";
import { SAMPLE_PLAYER } from "../../lib/samplePgn";
import PlayerPrompt from "./PlayerPrompt";
import { L } from "../../lib/hints/core";
import { TrainingSkeleton } from "../TrainingSkeleton";
import ConfirmDialog from "../ConfirmDialog";
import AccuracyTrend from "./AccuracyTrend";
import ThemeExercises from "./ThemeExercises";
import PuzzleTrainer from "./PuzzleTrainer";
import { useDailyPuzzle } from "./useDailyPuzzle";
import EndgameTrainer from "./EndgameTrainer";
import TrapTrainer from "./TrapTrainer";
import OpeningLearner from "./OpeningLearner";
import { DRILL_ROUNDS, favoritesToReview } from "../../lib/drill";
import { loadOpeningStudy } from "../../lib/openingBook";
import { loadTrapProgress } from "../../lib/traps";
import { loadFavorites } from "../../lib/favorites";
import RepertoireTrainer from "./RepertoireTrainer";
import { loadRepertoireState, pickRepertoire, repertoireToMove } from "../../lib/repertoire";
import { ENDGAME_GOAL_LABELS,ENDGAME_SESSION_SIZE, endgameToMove, loadEndgameState, loadEndgames, pickEndgames, type EndgameDrill } from "../../lib/endgames";
import { dailyStatus, loadDailyState } from "../../lib/puzzleModes";
import { loadThreatReading, missedSignals, sessionHabits, sessionHabitsComment, weakestAnswer } from "../../lib/threatReading";
import { showsSignal, trainsAnswerKind } from "../../lib/habitFocus";
import OpeningStats from "./OpeningStats";
import EndgameStats from "./EndgameStats";
import { endgameCostLine } from "../../lib/endgameStats";
import MotifStats from "./MotifStats";
import { type TacticThemeId } from "../../lib/tacticThemes";
import { PUZZLE_SESSION_SIZE, loadPuzzles, loadPuzzleState, pickPuzzles, puzzleToMove, type Puzzle } from "../../lib/puzzles";
import FlawStats from "./FlawStats";
import { CoachBubble, TypedText } from "./ExerciseFeedback";
import { useSettings } from "../../hooks/useSettings";
import { useI18n } from "../../hooks/useI18n";
import { useBackToClose } from "../../hooks/useBackToClose";
import { flawSessionVerdict } from "../../lib/recurringFlaw";
import SessionSummaryDialog from "./SessionSummaryDialog";
import { DAILY_GOAL, activeStreak, dailyGoalLine, todayPositions } from "../../lib/dailyGoal";
import { loadOpeningTable, matchOpening, openingName, theoryExitNote, type OpeningTable } from "../../lib/openings";
import { WEAKNESS_META, type WeaknessId } from "../../lib/diagnostic";
import { inputPending } from "../../lib/inputPending";

import { LAST_STAGE, useTrainingAnalysis } from "./useTrainingAnalysis";
import { NO_DATA, keepIfSame, sameTrainingData } from "./trainingRefresh";
import { FOCUS_SESSIONS, ATELIERS, BILAN, isAtelier, isBilan, type AtelierId, type BilanId, type InspectorTab } from "./trainingTabs";
import { clearPausedSession, clearPausedWorkshop, loadPausedSession, loadPausedWorkshop, savePausedSession, savePausedWorkshop, type PausedSession, type WorkshopKind } from "../../lib/pausedSession";
import { SESSION_STORAGE_KEY, readSessions, sessionEnd, type SessionRecord } from "./trainingSessions";
import { rememberReminderWeakness, resyncTrainingReminder } from "../../lib/trainingReminder";
import { SegmentedControl } from "../SegmentedControl";
import { SessionStrip, SessionStripSlot } from "./SessionStrip";
import { DrillPlayerSlots } from "./DrillStage";

const WEEKLY_GOAL = 50;
const FOCUS_ICON: Record<string, typeof Crown> = { endgame: Crown, opening: BookOpen };

/** Does the item's position belong to this theme? */
function hasTheme(themesByKey: Map<string, WeaknessId[]>, item: PracticeItem, id: WeaknessId): boolean {
  return Boolean(item.move && themesByKey.get(positionKey(item.move))?.includes(id));
}

/** Stays mounted when the tab is hidden: the session and the exercise in progress are kept. */
/** `onOpenGame`: opens the analysis of a game (point of the accuracy curve). */
/** Tab shown, kept for the life of the browser tab so that a reload does not go back to “Mon jeu”. */
const TAB_KEY = "chessgraal-training-tab";
const SAVED_TABS: readonly InspectorTab[] = ["themes", "puzzles", "finales", "repertoire", "openings", "traps", "progress", "diagnostic"];
function readSavedTab(): InspectorTab {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return SAVED_TABS.find((tab) => tab === saved) ?? "progress";
  } catch { return "progress"; }
}

function TrainingCenter({ active = true, sessionRequest = null, onOpenGame, onBackChange, onImport, onOpenPosition }: { active?: boolean; sessionRequest?: { at: number; focus: "weakness" | "any" } | null; onOpenGame?: (gameId: string, ply?: number) => void; onBackChange?: (back: { label: string; go: () => void } | null) => void; onImport?: () => void; onOpenPosition?: (fen: string, flipped: boolean) => void }) {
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
  const centerRef = useRef<HTMLElement | null>(null);
  // We arrive on “Mon jeu” (first tab); the Workshops stay one click away. A reload of the page comes back to the tab it was on.
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(readSavedTab);
  const [lastAtelier, setLastAtelier] = useState<AtelierId>(() => { const saved = readSavedTab(); return isAtelier(saved) ? saved : "puzzles"; });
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
  const [sessionItems, setSessionItems] = useState<PracticeItem[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  // Problem of the day session: its summary is the problem's, not a session's.
  const [sessionDaily, setSessionDaily] = useState(false);
  /** Session of problems, endgames or repertoire (and not of your mistakes): “Rejouer une session” would make no sense at the end. */
  const [sessionBank, setSessionBank] = useState(false);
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
  const { coachStyle } = useSettings();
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
    const common = { index: sessionIndex, offset: sessionOffset, startedAt: sessionStartedAt, id: sessionId, progress: sessionProgress, seconds };
    if (workshopKind) { savePausedWorkshop({ ...common, kind: workshopKind, moves: sessionItems.map((item) => item.move as ReviewMove) }); return; }
    // The problem of the day and the repertoire are not in the mistakes queue: they are not resumed.
    if (sessionItems.some((item) => !item.move || item.classification === "puzzle" || item.classification === "endgame" || item.classification === "repertoire")) return;
    savePausedSession({ ...common, keys: sessionItems.map((item) => positionKey(item.move as ReviewMove)), flaw: sessionFlaw });
  }, [sessionActive, sessionItems, sessionIndex, sessionFlaw, sessionOffset, sessionStartedAt, sessionId, sessionProgress, workshopKind]);

  const [openingTable, setOpeningTable] = useState<OpeningTable | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOpeningTable().then((table) => !cancelled && setOpeningTable(table)).catch(() => undefined).finally(() => !cancelled && setTableSettled(true));
    return () => { cancelled = true; };
  }, []);
  const { availablePlayers, diagnosticSamples, accuracyTrend, motifsReady, errorsReady, themesProgress, themeItems, motifs, openingStats, costlyOpening, openingCost, endgameStats, costlyEndgame, repertoireLines, theoryExitStat, theoryExit, flaws, diagnosis, latestItems, openingItems, endgameItems, theoryExitItems, exitKeys, trainableThemes, levelAssessment, themesByKey, due, flawKeys } = useTrainingAnalysis({ trainingData, stage, followedPlayer, stats, adaptive, openingTable });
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
  // Problem bank, loaded at the first exercise: it fills in the twin positions when the games have none.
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
  // Positions already offered as twins: chaining twins does not go back.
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
  const [autoStart, setAutoStart] = useState<"openings" | "traps" | null>(null);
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

  // Context of the original game for the exercise board (same information as in the Review).
  const exerciseContext = useMemo<ExerciseContext | undefined>(() => {
    if (!activeMove) return undefined;
    if (activeMove.puzzle) return { previousMoveUci: activeMove.puzzle.setupUci };
    if (activeMove.repertoire) return { previousMoveUci: activeMove.repertoire.setupUci ?? undefined };
    const key = positionKey(activeMove);
    const item = latestItems.find((candidate) => candidate.move && positionKey(candidate.move) === key);
    if (!item) return undefined;
    const context: ExerciseContext = { players: item.players, ...(motifsReady ? { motifs } : {}) };
    const themes = themesByKey.get(key) ?? [];
    const themeId = themes[0];
    if (themeId) {
      const meta = WEAKNESS_META[themeId];
      context.theme = { id: themeId, title: meta.title, rule: meta.rule, tips: meta.tips };
    }
    const review = item.sourceReview;
    if (!review) return context;
    const plies = activeMove.ply - 1; // moves played before the exercise position
    const book = openingTable ? matchOpening(review.moves.map((reviewMove) => reviewMove.fenAfter), openingTable) : null;
    if (book && activeMove.ply === book.lastTheoryPly + 1) context.theoryNote = theoryExitNote(book, true);
    context.captured = getCapturedPieces(review, plies);
    context.previousMoveUci = plies >= 1 ? review.moves[plies - 1]?.uci : undefined;
    if (item.sourcePgn) {
      const inspection = inspectClocks(item.sourcePgn, review.game.moves, review.game.headers);
      const label = (color: "w" | "b") => {
        const seconds = inspection.clocks ? clockAfterPlies(inspection.clocks, plies, color) : null;
        return seconds === null ? "--:--" : formatClock(seconds);
      };
      context.clocks = { w: label("w"), b: label("b"), note: inspection.status !== "ok" ? inspection.detail : undefined };
    }
    return context;
  }, [activeMove, latestItems, themesByKey, openingTable, motifs, motifsReady]);


  // Next exercise on the same theme (outside a session): preferably due or never worked, close to the current level.
  const nextSameThemeMove = useMemo(() => {
    const themeId = exerciseContext?.theme?.id as WeaknessId | undefined;
    if (!activeMove || !themeId) return null;
    const currentKey = positionKey(activeMove);
    const now = Date.now();
    const candidates = latestItems.filter(
      (item) => item.move && positionKey(item.move) !== currentKey && themesByKey.get(positionKey(item.move))?.includes(themeId),
    );
    return candidates.sort((first, second) => preference(first, now) - preference(second, now))[0]?.move ?? null;
  }, [activeMove, exerciseContext, latestItems, themesByKey, levelAssessment]);
  const rate = stats.attempts ? Math.round(stats.successes / stats.attempts * 100) : 0;
  const now = new Date();
  const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weeklyPositions = sessions.filter((session) => new Date(session.startedAt) >= monday && session.status === "completed").reduce((sum, session) => sum + session.completed, 0);
  const streak = activeStreak(sessions, now);
  const dayPositions = todayPositions(sessions, now);
  const goalReached = dayPositions >= DAILY_GOAL;

  // On returning to the tab: rereads the analyses and statistics modified in the meantime.
  // Not on mount: the data was just read, rereading it would recompute everything a second time.
  /** Last answer of the session: the duration stops there, not at the click on “Suivant”, which may come well after. */
  const lastAnswerAt = useRef<number | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (active) refresh();
  }, [active]);
  // Unchanged states keep their reference: returning to the tab does not rerun all the calculations.
  function refresh() {
    setFollowedPlayer(getDefaultPlayer());
    setStats((previous) => keepIfSame(previous, readStats()));
    setSessions((previous) => keepIfSame(previous, readSessions()));
    setTrainingData((previous) => { const next = readTrainingData(); return previous !== NO_DATA && sameTrainingData(previous, next) ? previous : next; });
    setAdaptive((previous) => keepIfSame(previous, loadAdaptive()));
  }
  function persistSession(status: "completed" | "abandoned", completed: number, progress = sessionProgress) {
    if (!sessionStartedAt) return null;
    const segmentStartedAt = new Date(segmentStart.current).toISOString();
    const ended = sessionEnd(status, segmentStartedAt, lastAnswerAt.current, new Date());
    // A resumed session keeps its identifier: its “abandoned” record is replaced, not doubled; the total stays the original one.
    const record: SessionRecord = { id: sessionId, startedAt: sessionStartedAt, completedAt: ended.toISOString(), status, planned: sessionOffset + sessionItems.length, completed, attempts: progress.attempts, successes: progress.successes, ...(sessionFlaw ? { flaw: sessionFlaw, held: progress.held } : {}), durationSeconds: priorSeconds.current + Math.max(0, Math.round((ended.getTime() - segmentStart.current) / 1000)) };
    const next = [record, ...readSessions().filter((other) => other.id !== record.id)].slice(0, 30);
    try { localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next)); } catch { /* The session stays usable if storage is unavailable. */ }
    setSessions(next);
    resyncTrainingReminder();
    setSessionFinished(status === "completed" ? record : null);
    return record;
  }
  /** The remaining exercises of the interrupted session, those no longer in the queue being discarded. */
  const pausedItems = useMemo(() => {
    if (!paused) return [];
    const byKey = new Map(latestItems.flatMap((item) => (item.move ? [[positionKey(item.move), item] as const] : [])));
    return paused.keys.slice(paused.index).flatMap((key) => byKey.get(key) ?? []);
  }, [paused, latestItems]);
  /** Opens a session on these exercises: progress at zero, first exercise displayed; `resume` continues an interrupted session. */
  function beginSession(sessionItems: PracticeItem[], flaw: string | null = null, startedAt = new Date().toISOString(), resume?: Omit<PausedSession, "keys" | "flaw">) {
    const offset = resume ? (resume.offset ?? 0) + resume.index : 0;
    setSessionItems(sessionItems); setSessionIndex(0); setSessionOffset(offset); setSessionFlaw(flaw);
    setSessionProgress(resume?.progress ?? { attempts: 0, successes: 0, held: 0, completed: offset });
    setSessionId(resume?.id ?? `${Date.parse(startedAt)}-${Math.random().toString(36).slice(2, 8)}`);
    priorSeconds.current = resume?.seconds ?? 0; segmentStart.current = Date.now();
    lastAnswerAt.current = null;
    setSessionStartedAt(resume?.startedAt ?? startedAt); setSessionActive(true); setSessionDaily(false); setSessionBank(false); setWorkshopKind(null); setSessionFinished(null); setSelected(null);
    showExercise();
  }
  // Resumes at the exercise where we stopped, with the counter, the score and the total of the original session.
  function resumeSession() {
    if (!paused || !pausedItems.length) return;
    setAdaptive(loadAdaptive());
    beginSession(pausedItems, paused.flaw, undefined, paused);
  }
  function startSession(only?: WeaknessId) {
    launchSession(items.filter((item) => !only || hasTheme(themesByKey, item, only)));
  }
  // The whole queue, not only the due reviews: the flaw is worked on when you decide.
  function startOpeningSession() {
    launchSession(openingItems, costlyOpening ? openingName(costlyOpening.opening) : undefined, exitKeys);
  }
  function startEndgameSession() {
    launchSession(endgameItems, costlyEndgame?.label);
  }
  function startTheoryExitSession() {
    launchSession(theoryExitItems, theoryExitStat ? `${openingName(theoryExitStat.opening)} ·${L("sortie de théorie", "leaving theory")}` : undefined);
  }
  function startFlawSession() {
    launchSession(latestItems.filter((item) => item.move && flawKeys.has(positionKey(item.move))), flaws[0]?.label);
  }
  function levelOfItem(item: PracticeItem) {
    const move = item.move as ReviewMove;
    return difficultyOf({ classification: move.classification, cpLoss: move.cpLoss, missedMate: item.classification === "missed-mate" });
  }
  // Preferably due or never worked, then close to the current level.
  function preference(item: PracticeItem, now: number) {
    return (!item.attempted || isDue(item.dueAt ? { dueAt: item.dueAt } : null, now) ? 0 : 10) + Math.abs(levelOfItem(item) - levelAssessment.level);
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
    dropPaused(pendingStart.slot);
    setPendingStart(null);
    pendingStart.start();
  }
  function launchSession(source: PracticeItem[], flaw?: string, leadKeys?: Set<string>, confirmed = false) {
    if (sessionActive) return;
    if (!confirmed && askReplacePaused("games", () => launchSession(source, flaw, leadKeys, true))) return;
    const pool = source.filter((item) => item.move);
    if (!pool.length) return;
    // Adaptive selection: due reviews first, then the current level, a little easier and a little harder.
    const freshAdaptive = loadAdaptive();
    const assessment = assessLevel(freshAdaptive.log);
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
      assessment.level,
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
  }
  /** Session of problems or endgames: the selection (reviews, level, theme) is already done by the bank. */
  function launchBankSession(moves: ReviewMove[], classification: "puzzle" | "endgame" | "repertoire", daily = false, confirmed = false) {
    if (!moves.length) return;
    const kind = daily || classification === "repertoire" ? null : classification;
    if (!confirmed && kind && askReplacePaused(kind, () => launchBankSession(moves, classification, daily, true))) return;
    const date = new Date().toISOString();
    beginSession(moves.map((move) => ({ ply: move.ply, classification, accepted: false, date, move })), null, date);
    setSessionDaily(daily);
    setSessionBank(true);
    setWorkshopKind(kind);
  }
  function resumeWorkshop(kind: WorkshopKind) {
    const session = workshops[kind];
    if (!session) return;
    const { moves, index } = session;
    const date = new Date().toISOString();
    beginSession(moves.slice(index).map((move) => ({ ply: move.ply, classification: kind, accepted: false, date, move })), null, date, session);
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
      setSessionActive(false);
    }
  }
  function quitSession() { setDetour(null); persistSession("abandoned", sessionProgress.completed); setSessionActive(false); setSessionItems([]); refresh(); }

  function renderInspector(exerciseContent: ReactNode) {
    // With no exercise running, we land back on the tab it was launched from.
    const shownTab = !activeMove && inspectorTab === "exercise" ? exerciseOrigin.current : inspectorTab;
    let tabContent: ReactNode;
    if (shownTab === "exercise") {
      tabContent = exerciseContent;
    } else if (shownTab === "progress") {
      // No session yet: no column of zeros, a sentence saying when the numbers will appear (the daily goal stays, it is a target).
      const fresh = stats.attempts === 0 && dayPositions === 0 && weeklyPositions === 0 && streak === 0;
      tabContent = <div className="training-progress-panel">
        {fresh && <p className="training-progress-fresh">{L("Tes statistiques (réussites, taux, série) apparaîtront après ta première séance.", "Your statistics (successes, rate, streak) will appear after your first session.")}</p>}
        {!fresh && <div className="training-progress-metrics"><article><span>{L("Tentatives", "Attempts")}</span><strong>{stats.attempts}</strong></article><article><span>{L("Réussites", "Successes")}</span><strong>{stats.successes}</strong></article><article><span>{L("Taux", "Rate")}</span><strong>{rate}%</strong></article><article><span>{L("À réviser", "To review")}</span><strong>{due.length}</strong></article></div>}
        {!fresh && <p className="training-footnote" title={`${levelAssessment.reasons.join(" ")} ${L("Le niveau monte seulement après au moins 5 tentatives sans aide importante à chaque niveau.", "The level only goes up after at least 5 attempts without significant help at each level.")}`}>{L(`Niveau ${levelAssessment.level} sur 3`, `Level ${levelAssessment.level} of 3`)} · {DIFFICULTY_LABELS[levelAssessment.level]}</p>}
        <section className="training-progress-card"><div><span className="review-eyebrow">{L("OBJECTIF DU JOUR", "TODAY’S GOAL")}</span><p>{Math.min(dayPositions, DAILY_GOAL)} / {DAILY_GOAL} positions · {goalReached ? L("atteint, bravo !", "reached, well done!") : L("dans les sessions terminées", "in completed sessions")}</p><div className="training-goal-track" role="progressbar" aria-label={L("Objectif du jour", "Daily goal")} aria-valuemin={0} aria-valuemax={DAILY_GOAL} aria-valuenow={Math.min(DAILY_GOAL, dayPositions)}><i style={{ width: `${Math.min(100, dayPositions / DAILY_GOAL * 100)}%` }} /></div></div></section>
        {!fresh && <section className="training-progress-card"><div><span className="review-eyebrow">{L("OBJECTIF HEBDOMADAIRE", "WEEKLY GOAL")}</span><p>{weeklyPositions} / {WEEKLY_GOAL} {L("positions dans les sessions terminées", "positions in completed sessions")}</p><div className="training-goal-track" role="progressbar" aria-label={L("Objectif hebdomadaire", "Weekly goal")} aria-valuemin={0} aria-valuemax={WEEKLY_GOAL} aria-valuenow={Math.min(WEEKLY_GOAL, weeklyPositions)}><i style={{ width: `${Math.min(100, weeklyPositions / WEEKLY_GOAL * 100)}%` }} /></div></div></section>}
        {!fresh && <div className="training-streak"><span className="training-streak-icon" aria-hidden="true">✦</span><strong>{streak} {streak === 1 ? L("jour", "day") : L("jours", "days")}</strong><span>{L("de série active", "current streak")}</span></div>}
        {topWeakness && <section className="training-progress-card training-weak-card"><div>
          <span className="review-eyebrow">{L("TON POINT FAIBLE N°1", "YOUR NO. 1 WEAKNESS")}</span>
          <p><strong>{topWeakness.title}</strong></p>
          <p>{topWeakness.summary}</p>
          {!sessionActive && <button type="button" className="secondary-button" onClick={() => startSession(topWeakness.id)} disabled={!topWeaknessCount} title={t("stat.trainTitle", { count: Math.min(topWeaknessCount, 10) })}><Dumbbell size={16} aria-hidden="true" />{L("S’entraîner", "Train")} · {Math.min(topWeaknessCount, 10)}</button>}
        </div></section>}
        <AccuracyTrend trend={accuracyTrend} onOpen={onOpenGame} />
      </div>;
    } else if (shownTab === "themes") {
      // Before the end of the calculation, the positions already done are listed (sessions wait, the lists are incomplete).
      const waiting = <p className="training-footnote" role="status">{L("Calcul des thèmes de tes erreurs…", "Working out the themes of your mistakes…")}{themesProgress > 0 ? ` ${themesProgress} %` : ""}</p>;
      tabContent = errorsReady || themeItems.length > 0
        ? <>
          {!errorsReady && waiting}
          <ThemeExercises key={focusTheme ?? ""} initialTheme={focusTheme} items={themeItems} levelOf={levelOfItem} busy={sessionActive || !errorsReady} onStart={(list) => launchSession(list)} onOpen={openOne} />
        </>
        : waiting;
    } else if (shownTab === "puzzles") {
      tabContent = <PuzzleTrainer busy={sessionActive} onStart={(moves) => launchBankSession(moves, "puzzle")} stage={calcStage} onBack={setTrainerBack} timed={timedRun} onTimedChange={setTimedRun} shortcuts={mobile ? dailyRushButtons() : undefined} resume={panelResume("puzzle")} />;
    } else if (shownTab === "finales") {
      tabContent = <EndgameTrainer busy={sessionActive} onStart={(moves) => launchBankSession(moves, "endgame")} resume={panelResume("endgame")} />;
    } else if (shownTab === "repertoire") {
      tabContent = <RepertoireTrainer lines={repertoireLines} busy={sessionActive} onStart={(moves) => launchBankSession(moves, "repertoire")} withSession={mobile} />;
    } else if (shownTab === "openings") {
      tabContent = <OpeningLearner stage={calcStage} busy={Boolean(activeMove)} focus={learnFocus} autoStart={autoStart === "openings"} onStarted={autoStarted} onBack={setTrainerBack} onRunChange={setLearningRun} />;
    } else if (shownTab === "traps") {
      tabContent = <TrapTrainer stage={calcStage} busy={Boolean(activeMove)} autoStart={autoStart === "traps"} onStarted={autoStarted} onBack={setTrainerBack} onOpenPosition={onOpenPosition} onRunChange={setLearningRun} />;
    } else if (shownTab === "diagnostic") {
      tabContent = <DiagnosticPanel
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
      {!activeMove && sessionActive && shownTab !== "puzzles" && shownTab !== "finales" && shownTab !== "traps" && shownTab !== "openings" && <div className="training-toolbar">
        <button className="tertiary-button" type="button" onClick={quitSession}><X size={16} aria-hidden="true" />{t("training.quit")}</button>
      </div>}
      {sessionActive && <SessionStrip wording={L("Exercice ", "Exercise ")} now={sessionOffset + sessionIndex + 1} total={sessionOffset + sessionItems.length} extra={sessionMove && <span className="session-wording">{sessionMove.puzzle ? ` · ${L("Problème", "Puzzle")} ${sessionMove.puzzle.rating}` : sessionMove.endgame ? ` · ${L("Finale", "Endgame")} ${ENDGAME_GOAL_LABELS[sessionMove.endgame.goal].toLowerCase()}` : sessionMove.repertoire ? ` · ${L("Répertoire", "Repertoire")}` : ` · ${L("Niveau", "Level")} ${difficultyOf({ classification: sessionMove.classification, cpLoss: sessionMove.cpLoss, missedMate: sessionMove.tacticalMotifs?.some((motif) => motif.type === "missed-mate") })}`}</span>} />}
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
  const wrongPseudoExplanation = () => L(`“${followedPlayer}” n’apparaît dans aucune de tes parties analysées. Corrige ton pseudo : tes erreurs deviendront des exercices.`, `“${followedPlayer}” is in none of your analysed games. Correct your username: your mistakes will then become exercises.`);
  const gamesExplanation = () => L("Ici, les exercices viennent de tes propres parties : importe une partie (PGN), l’analyse repère tes erreurs et en fait des exercices.", "Exercises here come from your own games: import a game (PGN), the analysis spots your mistakes and turns them into exercises.");
  function savePseudo(name: string) { setDefaultPlayer(name); refresh(); }
  function firstStepActions() {
    if (needsPseudo) return <PlayerPrompt players={availablePlayers} onSave={savePseudo} />;
    return <>
      <div className="training-empty-actions">
        {onImport && <button type="button" className="primary-button" title={L("Importer une partie", "Import a game")} onClick={onImport}><Download size={16} aria-hidden="true" />{L("Importer une partie", "Import a game")}</button>}
      </div>
      {/* The workshops need no game: offered right away so the tab is never a dead end. */}
      <p className="training-empty-note">{L("Pas de partie ? Ces ateliers n’en ont pas besoin :", "No game? These workshops do not need one:")}</p>
      <div className="training-empty-actions training-empty-workshops">
        <button type="button" className="secondary-button" title={L("Essayer les problèmes", "Try the puzzles")} onClick={() => { void loadPuzzles().then((bank) => { const moves = puzzleMoves(bank); if (moves.length) launchBankSession(moves, "puzzle"); }).catch(() => {}); }}><PuzzleIcon size={16} aria-hidden="true" />{L("Problèmes", "Puzzles")} · {PUZZLE_SESSION_SIZE}</button>
        {trapsButton()}
        {myTrainingButton()}
      </div>
    </>;
  }
  function abandonPaused() { if (confirmAbandon) dropPaused(confirmAbandon); setConfirmAbandon(null); }
  const dailyTitle = L("Problème du jour", "Daily puzzle") + " · " + (dailyPuzzle.status === "solved" ? L("réussi aujourd’hui", "solved today") : dailyPuzzle.status === "failed" ? L("raté aujourd’hui, il reviendra en révision", "missed today, it will come back for review") : dailyPuzzle.rating ? L(`classement ${dailyPuzzle.rating}`, `rating ${dailyPuzzle.rating}`) : "…")
    + (dailyPuzzle.streak > 0 ? ` · ${L(`série de ${dailyPuzzle.streak} jour${dailyPuzzle.streak > 1 ? "s" : ""}`, `${dailyPuzzle.streak}-day streak`)}` : "");
  /** Resume / abandon of an interrupted session, the same everywhere; `label` names the session where several can be resumed. */
  function resumeRow(slot: "games" | WorkshopKind, label = L("Reprendre", "Resume"), className = "primary-button") {
    const session = slot === "games" ? paused : workshops[slot];
    if (sessionActive || !session || !leftIn(slot)) return null;
    const total = "moves" in session ? session.moves.length : session.keys.length;
    const done = session.offset ?? 0;
    return <div className="training-home-actions">
      <button type="button" className={className} title={`${L("Reprendre la session", "Resume the session")} · ${leftIn(slot)} ${L("position(s) restante(s)", "position(s) left")}`} onClick={slot === "games" ? resumeSession : () => resumeWorkshop(slot)}><Play size={16} aria-hidden="true" />{label} · {done + session.index + 1}/{done + total}</button>
      <button type="button" className="tertiary-button" onClick={() => setConfirmAbandon(slot)}>{t("training.abandon")}</button>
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
      {!resuming && items.length > 0 && <div className="training-home-actions">
        <button type="button" className="primary-button" onClick={() => startSession()} disabled={sessionActive}><Play size={16} aria-hidden="true" />{t("training.start", { count: Math.min(items.length, 10) })}</button>
      </div>}
      <div className="training-focus-sessions">
        {FOCUS_SESSIONS.filter(({ id }) => (focusCounts.get(id) ?? 0) > 0).map(({ id }) => {
          const Icon = FOCUS_ICON[id] ?? Target;
          return <button key={id} type="button" className="secondary-button" onClick={() => startSession(id)} disabled={!focusCounts.get(id) || sessionActive}><Icon size={16} aria-hidden="true" />{t(`training.focus.${id}`)} · {focusCounts.get(id)}</button>;
        })}
        {repertoireLines.length > 0 && <button type="button" className="secondary-button" title={L("Rejouer de mémoire tes propres coups d’ouverture", "Replay your own opening moves from memory")} aria-label={L("Séance de répertoire", "Repertoire session")} disabled={sessionActive}
          onClick={() => { const moves = pickRepertoire(repertoireLines, loadRepertoireState(), {}).flatMap((line) => repertoireToMove(line) ?? []); if (moves.length) launchBankSession(moves, "repertoire"); }}>
          <BookMarked size={16} aria-hidden="true" />{L("Répertoire", "Repertoire")}
        </button>}
      </div>
    </>;
    return actions;
  }
  /** Problem of the day and Time trial: in the “Ateliers” hub, and on a phone in the Problems panel. */
  function dailyButton() {
    return <button type="button" className="secondary-button" title={dailyTitle} aria-label={L("Problème du jour", "Daily puzzle")} disabled={!dailyPuzzle.move || sessionActive}
      onClick={() => dailyPuzzle.move && launchBankSession([dailyPuzzle.move], "puzzle", true)}>
      {dailyPuzzle.status === "solved" ? <CircleCheck size={16} aria-hidden="true" /> : <CalendarDays size={16} aria-hidden="true" />}{L("Problème du jour", "Daily puzzle")}
    </button>;
  }
  function rushButton() {
    return <button type="button" className="secondary-button" title={L("Contre la montre : 3 minutes, difficulté croissante, 3 erreurs permises", "Puzzle rush: 3 minutes, rising difficulty, 3 mistakes allowed")} aria-label={L("Contre la montre", "Puzzle rush")} disabled={sessionActive}
      onClick={() => { selectTab("puzzles"); setTimedRun(true); }}>
      <Timer size={16} aria-hidden="true" />{L("Contre la montre", "Puzzle rush")}
    </button>;
  }
  function dailyRushButtons() {
    return <>{dailyButton()}{rushButton()}</>;
  }
  const puzzleMoves = (bank = puzzleBank) => bank ? pickPuzzles(bank, loadPuzzleState(), { missed: missedSignals(loadThreatReading().log) }).flatMap((puzzle) => puzzleToMove(puzzle) ?? []) : [];
  const endgameMoves = () => endgameBank ? pickEndgames(endgameBank, loadEndgameState(), { family: null }).flatMap((drill) => endgameToMove(drill) ?? []) : [];
  /** “Ateliers” hub: a mixed session of problems or endgames, the problem of the day, the timer, the openings and the traps. The same buttons on every workshop tab (the central card never changes from one tab to the next). */
  /** “My favourites” (the favourite openings and traps): launched from the hub, offered only when there are favourites. */
  const hasFavorites = () => { const favorites = loadFavorites(); return favorites.openings.length + favorites.traps.length > 0; };
  function myTrainingButton() {
    const favorites = loadFavorites();
    if (favorites.openings.length + favorites.traps.length === 0) return null;
    const due = favoritesToReview(favorites, loadOpeningStudy(), loadTrapProgress(), Date.now());
    const title = L(`Série de ${DRILL_ROUNDS} manches sur tes ouvertures et pièges favoris · ${due ? `${due} à revoir` : "tout est su"}`, `Series of ${DRILL_ROUNDS} rounds on your favourite openings and traps · ${due ? `${due} to review` : "all known"}`);
    return <button type="button" className="secondary-button" title={title} aria-label={L("Mes favoris", "My favourites")}
      onClick={() => { selectTab("openings"); setAutoStart("openings"); }}><Star size={16} aria-hidden="true" />{L("Mes favoris", "My favourites")}{due > 0 && ` · ${due}`}</button>;
  }
  function trapsButton() {
    return <button type="button" className="secondary-button" title={L("Série mixte de pièges d’ouverture, à déjouer ou à tendre", "Mixed series of opening traps, to avoid or to set")} aria-label={L("Pièges d’ouverture", "Opening traps")}
      onClick={() => { selectTab("traps"); setAutoStart("traps"); }}><TrapIcon size={16} aria-hidden="true" />{L("Pièges", "Traps")} · {DRILL_ROUNDS}</button>;
  }
  function atelierActions() {
    const launch = (moves: ReviewMove[], kind: "puzzle" | "endgame") => { if (moves.length) launchBankSession(moves, kind); };
    const puzzlePaused = !sessionActive && leftIn("puzzle") > 0;
    const endgamePaused = !sessionActive && leftIn("endgame") > 0;
    // With favourites (and nothing to resume), they sit next to the puzzles, which stay the main action.
    const favoritesFirst = !puzzlePaused && !endgamePaused && hasFavorites();
    return <>
      {resumeRow("puzzle", L("Reprendre les problèmes", "Resume puzzles"))}
      {resumeRow("endgame", L("Reprendre les finales", "Resume endgames"), puzzlePaused ? "secondary-button" : "primary-button")}
      {/* As in My game, resuming replaces the launch of the same session. */}
      {!puzzlePaused && <div className="training-home-actions">
        <button type="button" className={endgamePaused ? "secondary-button" : "primary-button"} title={L("Séance mixte de problèmes tactiques", "Mixed session of tactical puzzles")} disabled={!puzzleBank || sessionActive}
          onClick={() => launch(puzzleMoves(), "puzzle")}><PuzzleIcon size={16} aria-hidden="true" />{L("Problèmes", "Puzzles")} · {PUZZLE_SESSION_SIZE}</button>
        {favoritesFirst && myTrainingButton()}
        {dailyButton()}
      </div>}
      <div className="training-focus-sessions">
        {puzzlePaused && dailyButton()}
        {rushButton()}
        {!favoritesFirst && myTrainingButton()}
        {trapsButton()}
        {!endgamePaused && <button type="button" className="secondary-button" title={L("Séance mixte de finales fondamentales", "Mixed session of fundamental endgames")} disabled={!endgameBank || sessionActive}
          onClick={() => launch(endgameMoves(), "endgame")}><Crown size={16} aria-hidden="true" />{L("Finales", "Endgames")} · {ENDGAME_SESSION_SIZE}</button>}
      </div>
    </>;
  }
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
  return <section ref={centerRef} className={`training-center${activeMove ? " is-exercising" : ""}`}>
    {confirmAbandon && (
      <ConfirmDialog title={t("training.abandonTitle")} confirmLabel={t("training.abandonConfirm")} onConfirm={abandonPaused} onCancel={() => setConfirmAbandon(null)}>
        <p>{t("training.abandonBody", { count: leftIn(confirmAbandon) })}</p>
      </ConfirmDialog>
    )}
    {pendingStart && (
      <ConfirmDialog title={t("training.replaceTitle")} confirmLabel={t("training.replaceConfirm")} onConfirm={confirmReplacePaused} onCancel={() => setPendingStart(null)}>
        <p>{t("training.replaceBody", { count: leftIn(pendingStart.slot) })}</p>
      </ConfirmDialog>
    )}
    <main className="training-workspace">
      {activeMove
        ? <ExercisePanel
          visible={active}
          // The language is part of the key: the coach's messages (refused move, solution, hint) are already written in the language of the time, so the exercise restarts in the new one.
          key={`${language}-${detour ? "detour" : sessionActive ? "session" : "single"}-${sessionIndex}-${activeMove.ply}-${activeMove.fenBefore}`}
          move={activeMove}
          context={exerciseContext}
          onNextSameTheme={!sessionActive && !detour && nextSameThemeMove ? () => setSelected(nextSameThemeMove) : undefined}
          autoAdvance={sessionActive && !detour}
          finishesSession={lastOfSession}
          onClose={detour ? () => setDetour(null) : sessionActive ? closeSessionExercise : () => { setSelected(null); refresh(); }}
          onAttemptRecorded={sessionActive && !detour ? (accepted, firstTry) => { lastAnswerAt.current = Date.now(); setSessionProgress((current) => ({ ...current, attempts: current.attempts + 1, successes: current.successes + (accepted ? 1 : 0), held: current.held + (firstTry ? 1 : 0) })); } : undefined}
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
                  <span className="review-eyebrow">{fromGames ? L("MON JEU", "MY GAME") : L("ATELIERS", "WORKSHOPS")}</span>
                  <h2>{wrongPseudo ? L("Pseudo introuvable", "Username not found") : needsPseudo ? L("Qui es-tu dans tes parties ?", "Who are you in your games?") : needsGames ? L("Aucune partie analysée", "No analysed game") : fromGames ? L("Par quoi commencer ?", "Where to start?") : L("Choisis un exercice", "Choose an exercise")}</h2>
                  <p>{wrongPseudo ? wrongPseudoExplanation() : needsPseudo ? L("Ton pseudo permet d’attribuer les erreurs à ton camp : elles deviennent alors des exercices.", "Your username lets us attribute the mistakes to your side: they then become exercises.") : needsGames ? gamesExplanation() : fromGames ? (pausedItems.length > 0 ? L("Reprends ta session en pause ou choisis un autre entraînement.", "Resume your paused session or pick another workout.") : L("Lance une session sur tes erreurs ou choisis un autre entraînement.", "Start a session on your mistakes or pick another workout.")) : L("Ces exercices ne dépendent pas de tes parties.", "These exercises do not depend on your games.")}</p>
                  {!fromGames && !compactHome && <p className="training-daily-line" role="status">{dailyGoalLine(dayPositions, streak)}</p>}
                  {fromGames ? (needsPseudo || needsGames ? firstStepActions() : homeActions()) : atelierActions()}
                </section>}
              inspector={renderInspector(null)}
            />
          </section>
        </section>}
    </main>
    {sessionFinished && !activeMove && <SessionSummaryDialog record={sessionFinished} daily={dailyResult} closeX={!dailyResult} onClose={() => setSessionFinished(null)}>
      {dailyResult ? <div className="training-home-actions"><button type="button" className="primary-button" onClick={() => setSessionFinished(null)}><X size={16} aria-hidden="true" />{L("Fermer", "Close")}</button></div> : <>
        {!sessionBank && <p className="training-daily-line" role="status">{dailyGoalLine(dayPositions, streak)}</p>}
        {/* Galahad's comment already summarises the thinking habits: no extra table. */}
        {!sessionBank && sessionComment && <div className="coach-chat" role="log" aria-label={L("Commentaire de Galahad", "Galahad’s comment")}>
          <CoachBubble avatarStyle={coachStyle} white={sessionItems[0]?.move?.color === "w"} mood="hint" speech={sessionComment}>
            <TypedText text={sessionComment} />
          </CoachBubble>
        </div>}
        {!sessionBank && fromGames && <div className="training-home-actions"><button type="button" className="primary-button" onClick={() => startSession()} disabled={!items.length} title={`${L("Rejouer une session", "Replay a session")} · ${Math.min(items.length, 10)} position(s)`}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Replay")} · {Math.min(items.length, 10)}</button></div>}
        {/* Same button as after a session on your games: a new session of the same workshop (problems or endgames). */}
        {sessionBank && (workshopKind === "puzzle" || workshopKind === "endgame") && <div className="training-home-actions"><button type="button" className="primary-button" onClick={() => { const kind = workshopKind; const moves = kind === "puzzle" ? puzzleMoves() : endgameMoves(); setSessionFinished(null); if (moves.length) launchBankSession(moves, kind); }}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Replay")} · {workshopKind === "puzzle" ? PUZZLE_SESSION_SIZE : ENDGAME_SESSION_SIZE}</button></div>}
      </>}
    </SessionSummaryDialog>}
  </section>;
}

/** Memoised: kept mounted behind the other tabs, it does not follow App's re-renders (every move in the Review). */
export default memo(TrainingCenter);
