import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { reviewPgn } from "../lib/review";
import type { ReviewResult } from "../lib/types";
import { saveReview } from "../lib/history";
import { loadLibrary, addPgnToLibrary, splitPgnGames, findLibraryGame, type LibraryGame } from "../lib/library";
import { saveAnalysis, hasValidAnalysis } from "../lib/analysisStore";
import { clampReviewPly } from "../lib/route";
import { keepScreenOn } from "../lib/screenWake";
import { recordAnalysisSpeed } from "../lib/analysisSpeed";
import { clearAnalysisRunning, markAnalysisRunning } from "../lib/analysisResume";
import type { AnalysisDepth } from "../lib/analysisDepth";
import type { AppTab } from "../components/AppNavigation";
import { tr } from "../i18n";

/**
 * Analysis of a game (or a series of games) by Stockfish: progress, error, cancellation and opening of the Review.
 * The application state that the analysis modifies (library, history, displayed Review, tab) is received as parameters.
 */
/** Display duration of the summary of a series of analyses. */
const BULK_STATUS_MS = 6000;

export function useAnalysisRunner({ pgn, depth, setLibrary, setPgn, setResult, setIndex, setReviewOrigin, setReviewStarted, setActiveTab, openGameIdRef }: {
  pgn: string;
  depth: AnalysisDepth;
  setLibrary: (games: LibraryGame[]) => void;
  setPgn: (pgn: string) => void;
  setResult: (result: ReviewResult | null) => void;
  setIndex: (index: number) => void;
  setReviewOrigin: (origin: "library" | "training") => void;
  setReviewStarted: (started: boolean) => void;
  setActiveTab: Dispatch<SetStateAction<AppTab>>;
  openGameIdRef: MutableRefObject<string | null>;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number; label: string }>({ done: 0, total: 0, label: "" });
  const [busy, setBusy] = useState(false);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const [analyzingGameId, setAnalyzingGameId] = useState<string | null>(null);
  const [bulkAnalysis, setBulkAnalysis] = useState<{ current: number; total: number; gameId: string; games?: LibraryGame[] } | null>(null);
  const [bulkStatus, setBulkStatus] = useState("");
  const bulkCancelRef = useRef(false);
  const inBulkRef = useRef(false);
  /** Games whose analysis has just finished without being opened: the global banner flags it until it has been seen or closed. */
  const [finished, setFinished] = useState<{ gameIds: string[] } | null>(null);
  const dismissFinished = useCallback(() => setFinished(null), []);
  // The series summary (finished, interrupted, failed) clears itself: failures stay in `error`.
  useEffect(() => {
    if (!bulkStatus) return;
    const timer = window.setTimeout(() => setBulkStatus(""), BULK_STATUS_MS);
    return () => window.clearTimeout(timer);
  }, [bulkStatus]);
  const [error, setError] = useState("");

  async function analyze(
    game?: LibraryGame,
    /** `queued`: games that follow in a series, to be resumed also if the page is reloaded. */
    options: { openResult?: boolean; queued?: string[] } = {},
  ): Promise<string | null> {
    if (busy) return tr("an.busy");

    const gamePgn = game?.pgn ?? pgn;

    if (!gamePgn.trim()) {
      setError(tr("an.pasteFirst"));
      return tr("an.emptyPgn");
    }

    // Several games pasted: they join the library and are analysed in series.
    const pastedGames = game ? [] : splitPgnGames(gamePgn);
    if (pastedGames.length > 1) {
      try {
        const added = addPgnToLibrary(pastedGames);
        setLibrary(loadLibrary());
        if (added.length === 0) {
          setError("");
          setProgress({ done: 0, total: 0, label: tr("an.alreadyInLibrary") });
          return null;
        }
        setPgn("");
        setActiveTab("library");
        void analyzeSelectedGames(added);
        return null;
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : tr("an.importFailed");
        setError(message);
        return message;
      }
    }

    setBusy(true);
    const releaseScreen = keepScreenOn();
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    setAnalyzingGameId(game?.id ?? null);
    setError("");
    setBulkStatus("");
    setProgress({
      done: 0,
      total: 0,
      label: tr("an.preparing"),
    });

    if (!game) {
      setResult(null);
      setIndex(0);
    }

    try {
      let libraryGame = game;

      if (!libraryGame) {
        const added = addPgnToLibrary(gamePgn);

        setLibrary(loadLibrary());

        libraryGame = added[0] ?? findLibraryGame(gamePgn);

        if (!libraryGame) {
          throw new Error(
            tr("an.gameNotFound"),
          );
        }

      }
      markAnalysisRunning({ gameIds: [libraryGame.id, ...(options.queued ?? [])], openResult: options.openResult !== false });

      const startedAt = Date.now();
      const firstPass = !hasValidAnalysis(libraryGame.id);
      const data = await reviewPgn(
        gamePgn,
        depth,
        (done: number, total: number, label: string) => {
          setProgress({ done, total, label });
        },
        controller.signal,
        hasValidAnalysis(libraryGame.id),
      );

      if (firstPass && data && Array.isArray(data.moves)) recordAnalysisSpeed(depth, Date.now() - startedAt, data.moves.length);

      if (!data || !data.game || !Array.isArray(data.moves)) {
        throw new Error(tr("an.invalidResult"));
      }

      saveReview(data);

      saveAnalysis({
        gameId: libraryGame.id,
        createdAt: new Date().toISOString(),
        review: data,
      });
      // Training works on it right away, so as not to do it all when it is opened after a series.
      const { id } = libraryGame;
      import("../lib/trainingWarmup").then(({ warmTraining }) => warmTraining(id)).catch(() => undefined);

      setLibrary(loadLibrary());
      if (options.openResult !== false) {
        openGameIdRef.current = libraryGame.id;
        setPgn(gamePgn);
        setResult(data);
        setIndex(clampReviewPly(0, data.moves.length));
        setReviewOrigin("library");
        setReviewStarted(false);
        setActiveTab("results");
      } else {
        if (libraryGame.id === openGameIdRef.current) {
          // Reanalysis of the open game: the Review must not keep the old version, and stays on the displayed move.
          setResult(data);
        }
        if (!inBulkRef.current) setFinished({ gameIds: [libraryGame.id] });
      }

      setProgress({
        done: data.moves.length,
        total: data.moves.length,
        label: tr("an.doneDot"),
      });
      return null;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : tr("an.unknownError");

      if (err instanceof DOMException && err.name === "AbortError") {
        setProgress({ done: 0, total: 0, label: tr("an.interrupted") });
      } else {
        setError(message);
      }
      setLibrary(loadLibrary());
      return message;
    } finally {
      clearAnalysisRunning();
      releaseScreen();
      analysisAbortRef.current = null;
      setBusy(false);
      setAnalyzingGameId(null);
    }
  }

  async function analyzeSelectedGames(games: LibraryGame[]) {
    if (busy || bulkAnalysis || games.length === 0) return;
    bulkCancelRef.current = false;
    const failedGames: string[] = [];
    const doneIds: string[] = [];
    setError("");
    setBulkStatus("");
    setFinished(null);
    setBulkAnalysis({ current: 0, total: games.length, gameId: "", games });
    inBulkRef.current = true;

    for (let index = 0; index < games.length; index += 1) {
      if (bulkCancelRef.current) break;
      const game = games[index];
      setBulkAnalysis({ current: index + 1, total: games.length, gameId: game.id, games });
      const failure = await analyze(game, { openResult: false, queued: games.slice(index + 1).map((next) => next.id) });
      if (bulkCancelRef.current) break;
      if (failure) failedGames.push(tr("an.gameFailure", { white: game.white, black: game.black, failure }));
      else doneIds.push(game.id);
    }

    inBulkRef.current = false;
    setBulkAnalysis(null);
    if (doneIds.length > 0 && !bulkCancelRef.current) setFinished({ gameIds: doneIds });
    setLibrary(loadLibrary());
    if (failedGames.length > 0) {
      setBulkStatus(tr("an.bulkFailed", { n: failedGames.length }));
      setError(tr("an.bulkFailedError", { n: failedGames.length, games: failedGames.join(" · ") }));
    } else if (bulkCancelRef.current) {
      setBulkStatus(tr("an.bulkInterrupted"));
    } else {
      setError("");
      setBulkStatus(tr(games.length === 1 ? "an.bulkDoneOne" : "an.bulkDoneMany", { n: games.length }));
    }
    bulkCancelRef.current = false;
  }

  function cancelBulkAnalysis() {
    bulkCancelRef.current = true;
    analysisAbortRef.current?.abort();
  }

  /** Interrupts the analysis in progress (the series, for its part, continues: see `cancelBulkAnalysis`). */
  function stopAnalysis() {
    analysisAbortRef.current?.abort();
  }

  return { progress, setProgress, busy, analyzingGameId, bulkAnalysis, bulkStatus, finished, dismissFinished, error, setError, analyze, analyzeSelectedGames, cancelBulkAnalysis, stopAnalysis };
}
