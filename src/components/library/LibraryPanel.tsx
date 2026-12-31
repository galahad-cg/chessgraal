import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, ChevronRight, ChevronDown, FileUp, MoreHorizontal, Play, SlidersHorizontal, CloudDownload, CopyMinus, Trash2, CircleCheck } from 'lucide-react';
import SearchField from '../SearchField';
import SelectField from '../SelectField';

import type { LibraryGame } from '../../lib/library';
import { loadAnalyses } from '../../lib/analysisStore';
import { loadAnalysisDepth } from '../../lib/analysisDepth';
import { getDefaultPlayer } from '../../lib/defaultPlayer';
import { loadOpenedGames } from '../../lib/openedGames';
import { dateMatchesQuery, monthKey, monthLabel, recordOf, summarizeGame, type GameSummary } from '../../lib/gameSummary';
import { inputPending } from '../../lib/inputPending';
import { useOpeningTable } from '../../lib/useOpeningMatch';
import { gameOpening, openingMatchesQuery, sideErrors } from '../../lib/gameOpening';
import { useI18n } from '../../hooks/useI18n';
import { HeroCard } from '../HeroCard';
import { LibraryCard, NO_PROGRESS } from './LibraryCard';
import { GameThumbSprite } from '../board/GameThumb';
import LibrarySummary, { recordText } from './LibrarySummary';
import LibraryBulkToolbar from './LibraryBulkToolbar';
import LibrarySyncButton from './LibrarySyncButton';
import { useSyncAction } from './useSyncAction';
import { SITE_LABEL } from '../../lib/gameSync';
import type { SyncChoice } from '../../lib/gameSync';
import { COLLAPSED_MONTHS_KEY, FILTERS_KEY, loadCollapsedMonths, loadFilters, type AnalysisFilter, type LibraryFilters } from './libraryStorage';
import { usePersonalNotes } from '../../hooks/usePersonalNotes';
import { noteCount, noteSearchText } from '../../lib/personalNotes';
import PopupMenu from '../PopupMenu';
import './LibraryPanel.css';
import { SegmentedControl } from '../SegmentedControl';

type LibraryPanelProps = {
  games: LibraryGame[];
  onAnalyze: (game: LibraryGame) => void;
  onAnalyzeSelected: (games: LibraryGame[]) => void;
  onDeleteGames?: (games: LibraryGame[]) => void;
  analysisBusy: boolean;
  bulkProgress: { current: number; total: number; gameId: string } | null;
  bulkStatus: string;
  positionProgress: { done: number; total: number; label: string };
  analysisError: string;
  analyzingGameId: string | null;
  onImport?: () => void;
  /** “Récupérer” button: new games of the accounts remembered at import. */
  onSync?: (choice: SyncChoice) => void;
  /** Brief banner (e.g. “Récupérer” with no saved username). */
  onNotice?: (message: string) => void;
  syncing?: boolean;
  /** Adds the sample game to the library (welcome card of the empty library). */
  /** Empty library: imports the sample game, analyses it and opens the exercises drawn from its mistakes. */
  onTrySample?: () => void;
  onOpenSettings?: () => void;
  onRemoveDuplicates?: () => void;
  onResetAll?: () => void;
  /** Game to show (return from the analysis banner): the list reveals it, scrolls to it and highlights it. `at` renews the request. */
  focusGame?: { id: string; at: number } | null;
};

const FORM_LENGTH = 20;

/** Cards mounted at the first render, then in batches: the full list of a large library no longer blocks the screen at launch. */
const FIRST_ROWS = 8;
const ROW_BATCH = 12;

export default function LibraryPanel({
  games,
  onAnalyze,
  onAnalyzeSelected,
  onDeleteGames,
  analysisBusy,
  bulkProgress,
  bulkStatus,
  positionProgress,
  analysisError,
  analyzingGameId,
  onImport,
  onSync,
  onNotice,
  syncing = false,
  onTrySample,
  onOpenSettings,
  onRemoveDuplicates,
  onResetAll,
  focusGame = null,
}: LibraryPanelProps) {
  const { t, language } = useI18n();
  const [filters, setFilters] = useState(loadFilters);
  const player = getDefaultPlayer();
  const { search, analysisFilter, sortOrder } = filters;
  // Without a tracked username (Settings), “Victoires” / “Défaites” cannot find anything: it falls back to “Tous”.
  const resultFilter = !player && (filters.resultFilter === 'won' || filters.resultFilter === 'lost') ? 'all' : filters.resultFilter;
  const updateFilter = <K extends keyof LibraryFilters>(key: K, value: LibraryFilters[K]) =>
    setFilters((current) => {
      const next = { ...current, [key]: value };
      try {
        localStorage.setItem(FILTERS_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable: the filters stay valid for the session */
      }
      return next;
    });
  const setSearch = (value: string) => updateFilter('search', value);
  const setResultFilter = (value: string) => updateFilter('resultFilter', value);
  const setAnalysisFilter = (value: AnalysisFilter) => updateFilter('analysisFilter', value);
  const setSortOrder = (value: string) => updateFilter('sortOrder', value);
  /** Settings behind the “Filters” button that differ from the default (result, sort): shown as a badge on it. */
  const changedSettings = (resultFilter !== 'all' ? 1 : 0) + (sortOrder !== 'newest' ? 1 : 0);
  const sync = useSyncAction(onSync ?? (() => undefined), onImport, onNotice);
  const [collapsedMonths, setCollapsedMonths] = useState(loadCollapsedMonths);
  const toggleMonth = (title: string) => setCollapsedMonths((current) => {
    const next = new Set(current);
    if (!next.delete(title)) next.add(title);
    try {
      localStorage.setItem(COLLAPSED_MONTHS_KEY, JSON.stringify([...next]));
    } catch {
      /* storage unavailable: the fallback is valid for the session */
    }
    return next;
  });
  const [selectedGameIds, setSelectedGameIds] = useState<Set<string>>(() => new Set());

  // A single storage read per render, instead of one lookup per game.
  // `games` changes when the library or an analysis changes (the caller rereads at every modification).
  const analyses = useMemo(() => new Map(loadAnalyses().map((analysis) => [analysis.gameId, analysis.review])), [games]);
  const analyzedCount = useMemo(() => games.filter((game) => analyses.has(game.id)).length, [games, analyses]);
  // Analysed games whose Review has never been opened (the panel is remounted on return to the tab: the reading is up to date).
  const opened = useMemo(() => loadOpenedGames(analyses.keys()), [analyses]);
  const isNew = (gameId: string) => analyses.has(gameId) && !opened.has(gameId);
  const notes = usePersonalNotes();
  const notedCount = useMemo(() => games.filter((game) => notes.games[game.id]).length, [games, notes]);
  const newCount = useMemo(() => games.filter((game) => analyses.has(game.id) && !opened.has(game.id)).length, [games, analyses, opened]);

  const summaries = useMemo(() => new Map(games.map((game) => [game.id, summarizeGame(game, player)])), [games, player, language]);
  /** Table of openings, null while it loads: the middle of the rows and the search by opening fill in once it is there. */
  const openingTable = useOpeningTable();

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();

    return games
      .filter((game) => {
        const matchesSearch =
          !query ||
          game.white.toLowerCase().includes(query) ||
          game.black.toLowerCase().includes(query) ||
          game.date.toLowerCase().includes(query) ||
          dateMatchesQuery(game.date, query) ||
          game.result.toLowerCase().includes(query) ||
          noteSearchText(notes, game.id).includes(query) ||
          (openingTable !== null && openingMatchesQuery(gameOpening(game.id, game.pgn, openingTable, analyses.get(game.id)?.moves), query));

        const matchesResult =
          resultFilter === 'all' ||
          (resultFilter === 'won' && summaries.get(game.id)?.outcome === 'win') ||
          (resultFilter === 'lost' && summaries.get(game.id)?.outcome === 'loss') ||
          game.result === resultFilter;

        const analyzed = analyses.has(game.id);

        const matchesAnalysis =
          analysisFilter === 'all' ||
          (analysisFilter === 'analyzed' && analyzed) ||
          (analysisFilter === 'not-analyzed' && !analyzed) ||
          (analysisFilter === 'new' && isNew(game.id)) ||
          (analysisFilter === 'noted' && Boolean(notes.games[game.id]));

        return matchesSearch && matchesResult && matchesAnalysis;
      })
      .sort((a, b) => {
        if (sortOrder === 'white') {
          return a.white.localeCompare(b.white);
        }

        if (sortOrder === 'black') {
          return a.black.localeCompare(b.black);
        }

        if (sortOrder === 'oldest') {
          return a.date.localeCompare(b.date);
        }

        return b.date.localeCompare(a.date);
      });
  }, [games, summaries, search, resultFilter, analysisFilter, sortOrder, notes, openingTable, language]);
  // In the order of the displayed list (top to bottom), so that a series is analysed as read; a game hidden by a filter comes after.
  const inDisplayOrder = useCallback((wanted: (game: LibraryGame) => boolean) => {
    const shown = filteredGames.filter(wanted);
    const shownIds = new Set(shown.map((game) => game.id));
    return [...shown, ...games.filter((game) => wanted(game) && !shownIds.has(game.id))];
  }, [filteredGames, games]);
  const selectedGames = useMemo(() => inDisplayOrder((game) => selectedGameIds.has(game.id)), [inDisplayOrder, selectedGameIds]);
  const allVisibleSelected = filteredGames.length > 0 &&
    filteredGames.every((game) => selectedGameIds.has(game.id));

  const toggleGameSelection = useCallback((gameId: string) => {
    setSelectedGameIds((current) => {
      const next = new Set(current);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return next;
    });
  }, []);
  // The parent may pass a new function at every render: the memoised cards always call the latest.
  const onAnalyzeRef = useRef(onAnalyze);
  onAnalyzeRef.current = onAnalyze;
  const analyzeStable = useCallback((game: LibraryGame) => onAnalyzeRef.current(game), []);

  function toggleVisibleSelection() {
    setSelectedGameIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) filteredGames.forEach((game) => next.delete(game.id));
      else filteredGames.forEach((game) => next.add(game.id));
      return next;
    });
  }

  const summaryOf = (game: LibraryGame) => summaries.get(game.id) as GameSummary;

  /** Accuracy of the tracked player; nothing if they did not play this game. */
  function accuracyOf(game: LibraryGame) {
    const review = analyses.get(game.id);
    const { side } = summaryOf(game);
    if (!review || !side) return null;
    const value = side === 'w' ? review.whiteAccuracy : review.blackAccuracy;
    return Number.isFinite(value) ? Math.round(value) : null;
  }

  /** Blunders and mistakes of the tracked player; nothing until the game is analysed. */
  function errorsOf(game: LibraryGame) {
    const review = analyses.get(game.id);
    const { side } = summaryOf(game);
    return review && side ? sideErrors(review.moves, side) : null;
  }

  /** Depth the game was analysed at when it is shallower than the current setting (its verdicts are the least reliable); nothing for an old analysis that did not record it. */
  const currentDepth = loadAnalysisDepth();
  function shallowDepthOf(game: LibraryGame) {
    const depth = analyses.get(game.id)?.depth;
    return depth !== undefined && depth < currentDepth ? depth : null;
  }

  const groupedByMonth = sortOrder === 'newest' || sortOrder === 'oldest';
  const [rowLimit, setRowLimit] = useState(FIRST_ROWS);
  useEffect(() => {
    if (rowLimit >= filteredGames.length) return;
    let timer = 0;
    // A pending tap (tab change just after launch) takes precedence over the next batch.
    const step = () => {
      if (inputPending()) { timer = window.setTimeout(step, 100); return; }
      setRowLimit((limit) => limit + ROW_BATCH);
    };
    timer = window.setTimeout(step, 80);
    return () => window.clearTimeout(timer);
  }, [rowLimit, filteredGames.length]);
  // Return from the analysis banner: whatever hides the game is lifted (filter, collapsed month, batch of cards not yet mounted), then the list scrolls to it.
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focusAt = focusGame?.at;
  useEffect(() => {
    if (!focusGame) return;
    const game = games.find((entry) => entry.id === focusGame.id);
    if (!game) return;
    if (!filteredGames.some((entry) => entry.id === game.id)) setFilters((current) => ({ ...current, search: '', resultFilter: 'all', analysisFilter: 'all' }));
    setCollapsedMonths((current) => {
      if (!current.has(monthKey(game.date))) return current;
      const next = new Set(current);
      next.delete(monthKey(game.date));
      return next;
    });
    setRowLimit(games.length);
    setFocusedId(game.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAt]);
  useEffect(() => {
    if (!focusedId) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(`.library-card[data-game-id="${CSS.escape(focusedId)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const timer = window.setTimeout(() => setFocusedId(null), 3500);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [focusedId]);
  // Sticky rows (columns bar, month headers) get data-stuck while they are pinned: the phone stylesheet only paints them then, so that in their natural place they show the app gradient instead of a darker flat band.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const listTop = list.getBoundingClientRect().top;
      const columns = list.querySelector<HTMLElement>(".library-columns");
      columns?.toggleAttribute("data-stuck", list.scrollTop > 0 || columns.getBoundingClientRect().top > listTop + 0.5 + (parseFloat(getComputedStyle(list).paddingTop) || 0));
      for (const month of list.querySelectorAll<HTMLElement>(".library-month")) {
        const section = month.parentElement;
        if (section) month.toggleAttribute("data-stuck", month.getBoundingClientRect().top > section.getBoundingClientRect().top + 0.5);
      }
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(list);
    schedule();
    return () => {
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const sections = useMemo(() => {
    if (!groupedByMonth) return [{ key: '', title: '', games: filteredGames }];
    const months = new Map<string, { title: string; games: LibraryGame[] }>();
    filteredGames.forEach((game) => {
      const key = monthKey(game.date);
      const group = months.get(key);
      if (group) group.games.push(game);
      else months.set(key, { title: monthLabel(game.date), games: [game] });
    });
    // A lone “Date inconnue” header teaches nothing: it is removed when there is no other group.
    if (months.size === 1 && months.has(monthKey(''))) return [{ key: '', title: '', games: filteredGames }];
    return [...months].map(([key, month]) => ({ key, title: month.title, games: month.games }));
  }, [filteredGames, groupedByMonth, language]);

  const playedGames = useMemo(() => games.filter((game) => summaries.get(game.id)?.side), [games, summaries]);
  const recentForm = useMemo(
    () => [...playedGames].sort((a, b) => b.date.localeCompare(a.date)).slice(0, FORM_LENGTH).reverse(),
    [playedGames],
  );

  const renderRow = (game: LibraryGame) => {
    const analyzing = (bulkProgress?.gameId || analyzingGameId) === game.id;
    return (
      <LibraryCard
        key={game.id}
        game={game}
        summary={summaryOf(game)}
        analyzed={analyses.has(game.id)}
        analysedMoves={analyses.get(game.id)?.moves}
        isAnalyzing={analyzing}
        isNewGame={isNew(game.id)}
        accuracy={accuracyOf(game)}
        errors={errorsOf(game)}
        shallowDepth={shallowDepthOf(game)}
        currentDepth={currentDepth}
        openings={openingTable}
        selected={selectedGameIds.has(game.id)}
        fullDate={!groupedByMonth}
        analysisBusy={analysisBusy}
        progress={analyzing ? positionProgress : NO_PROGRESS}
        notes={noteCount(notes, game.id)}
        onAnalyze={analyzeStable}
        selecting={selectedGames.length > 0}
        onToggle={toggleGameSelection}
        focused={focusedId === game.id}
      />
    );
  };

  let rowsLeft = rowLimit;

  return (
    <section className="library-panel">
      <GameThumbSprite />
      <header className="library-header">
        <h2 className="library-title">{t("library.title")}</h2>

        {games.length > 0 && (
          <LibrarySummary playedGames={playedGames} recentForm={recentForm} summaryOf={summaryOf} pendingCount={games.length - analyzedCount} analysisBusy={analysisBusy} onAnalyzeAll={() => onAnalyzeSelected(inDisplayOrder((game) => !analyses.has(game.id)))} />
        )}

        {games.length > 0 && <div className="library-header-actions">
          {/* One accent at most: none while games wait for analysis, else “Fetch” with a remembered account, else “Import”. */}
          {onSync && <LibrarySyncButton sync={sync} syncing={syncing} quiet={games.length > analyzedCount || !sync.linked} />}
          {onImport && (
            <button type="button" className={`library-import-button${games.length > analyzedCount || (onSync && sync.linked) ? ' is-quiet' : ''}`} onClick={onImport}>
              <FileUp size={16} aria-hidden="true" />{t("library.import")}
            </button>
          )}
          {(onRemoveDuplicates || onResetAll || (onSync && sync.available)) && (
            <PopupMenu className="library-menu" triggerClassName="library-menu-trigger menu-more" icon={<MoreHorizontal size={18} aria-hidden="true" />} label={t("library.manage")} title={t("library.manage")} role="menu">{(closeMenu) => <>
              {onSync && sync.available && (["chesscom", "lichess"] as const).map((site) => (
                <button key={site} type="button" role="menuitem" className="popup-menu-item" disabled={syncing} title={sync.hintOf(site)} onClick={() => { closeMenu(); sync.run(site); }}><CloudDownload size={16} aria-hidden="true" />{t("library.syncFrom", { site: SITE_LABEL[site] })}</button>
              ))}
              {onRemoveDuplicates && (
                <button type="button" role="menuitem" className="popup-menu-item" disabled={analysisBusy} onClick={() => { closeMenu(); onRemoveDuplicates(); }}><CopyMinus size={16} aria-hidden="true" />{t("library.removeDuplicates")}</button>
              )}
              {onResetAll && (
                <button type="button" role="menuitem" className="popup-menu-item is-danger" disabled={analysisBusy} onClick={() => { closeMenu(); onResetAll(); }}><Trash2 size={16} aria-hidden="true" />{t("library.resetData")}</button>
              )}
            </>}</PopupMenu>
          )}
        </div>}
      </header>

      {games.length > 0 && <div className="library-toolbar">
        <SegmentedControl className="library-segmented" label={t("library.analysisState")} value={analysisFilter} onChange={setAnalysisFilter} options={([['all', t('library.filterAll'), games.length], ['not-analyzed', t('library.filterToAnalyze'), games.length - analyzedCount], ['analyzed', t('library.filterAnalyzed'), analyzedCount], ['new', t('library.filterNew'), newCount], ['noted', t('library.filterNoted'), notedCount]] as const)
          .filter(([value, , count]) => (value !== 'new' && value !== 'noted') || count > 0 || analysisFilter === value)
          .map(([value, label, count]) => ({ value, label, count: count > 999 ? '999+' : count }))} />

        <SearchField id="library-search" className="library-search" value={search} onChange={setSearch} placeholder={t("library.searchPlaceholder")} label={t("library.searchLabel")} clearLabel={t("library.clearSearch")} />

        <PopupMenu className="library-filters" triggerClassName={`library-filters-trigger${changedSettings > 0 ? ' is-active' : ''}`} icon={<><SlidersHorizontal size={16} aria-hidden="true" /><span>{t("library.filters")}</span>{changedSettings > 0 && <b className="library-filters-count" aria-hidden="true">{changedSettings}</b>}</>} label={changedSettings > 0 ? t("library.filtersActive", { count: changedSettings }) : t("library.filters")}>{() => <div className="library-filters-panel">
          <label className="library-filters-field"><span>{t("library.filterResult")}</span>
            <SelectField label={t("library.filterResult")} value={resultFilter} onChange={setResultFilter} options={[
              { value: "all", label: t("library.resultAll") },
              { value: "won", label: player ? t("library.resultWon") : t("library.resultWonNoPlayer"), disabled: !player },
              { value: "lost", label: player ? t("library.resultLost") : t("library.resultLostNoPlayer"), disabled: !player },
              { value: "1/2-1/2", label: t("library.resultDraw") },
              { value: "1-0", label: t("library.resultWhiteWins") },
              { value: "0-1", label: t("library.resultBlackWins") },
              { value: "*", label: t("library.resultUnfinished") },
            ]} />
          </label>
          <label className="library-filters-field"><span>{t("library.sortLabel")}</span>
            <SelectField label={t("library.sortLabel")} value={sortOrder} onChange={setSortOrder} options={[
              { value: "newest", label: t("library.sortNewest") },
              { value: "oldest", label: t("library.sortOldest") },
              { value: "white", label: t("library.sortWhite") },
              { value: "black", label: t("library.sortBlack") },
            ]} />
          </label>
        </div>}</PopupMenu>
        {!player && onOpenSettings && (
          <button type="button" className="library-player-hint" onClick={onOpenSettings}>
            {t("library.setPlayer")}
          </button>
        )}
      </div>}

      {((selectedGames.length > 0 && !bulkProgress && !analyzingGameId) || bulkStatus || analysisError) && (
        <LibraryBulkToolbar
          selectedGames={selectedGames}
          analysisBusy={analysisBusy}
          showSelection={!bulkProgress && !analyzingGameId}
          bulkStatus={bulkStatus}
          analysisError={analysisError}
          onClearSelection={() => setSelectedGameIds(new Set())}
          onAnalyzeSelected={() => { onAnalyzeSelected(selectedGames); setSelectedGameIds(new Set()); }}
          onDelete={onDeleteGames ? () => { onDeleteGames(selectedGames); setSelectedGameIds(new Set()); } : undefined}
        />
      )}
      <div ref={listRef} className={`library-list ${selectedGames.length > 0 ? 'has-selection' : ''}`}>
        {games.length > 0 && <div className="library-columns">
          <label className="library-row-select" title={t("library.selectAllTitle")}>
            <input
              type="checkbox"
              className="library-check"
              checked={allVisibleSelected}
              disabled={analysisBusy || filteredGames.length === 0}
              onChange={toggleVisibleSelection}
              aria-label={t("library.selectAllLabel")}
            />
          </label>
          <span className="library-columns-count">
            {filteredGames.length === games.length ? t('library.selectAllTitle') : t('library.countOf', { shown: filteredGames.length, total: games.length })}
          </span>
          <span className="library-columns-legend" aria-hidden="true"><span>{t("library.colOpening")}</span><span>{t("library.colAccuracy")}</span></span>
        </div>}

        {games.length === 0 ? (
          <HeroCard className="library-welcome" title={t("library.welcome")}>
            <span>{t("library.welcomeText")}</span>
            <ol className="library-welcome-steps">
              <li><b>1</b>{t("library.step1")}</li>
              <li><b>2</b>{t("library.step2")}</li>
              <li><b>3</b>{t("library.step3")}</li>
            </ol>
            {onImport && <button type="button" className="primary-button" title={t("library.importMineTitle")} onClick={onImport}><FileUp size={16} aria-hidden="true" />{t("library.importMine")}</button>}
            {onTrySample && <>
              <small>{t("library.sampleHint")}</small>
              <button type="button" className="ghost-button" title={t("library.trySampleTitle")} onClick={onTrySample}><Play size={16} aria-hidden="true" />{t("library.trySample")}</button>
            </>}
          </HeroCard>
        ) : filteredGames.length === 0 ? (
          <div className="library-empty">
            {/* An empty “To analyse” list with everything analysed is a finished job, not a failed search. */}
            {analysisFilter === 'not-analyzed' && analyzedCount === games.length ? <>
              <CircleCheck size={25} />
              <strong>{t("library.allAnalyzed")}</strong>
            </> : <>
              <Search size={25} />
              <strong>{t("library.noneFound")}</strong>
              <span>{t("library.noneFoundHint")}</span>
            </>}
            {(search || resultFilter !== 'all' || analysisFilter !== 'all') && (
              <button
                type="button"
                className="library-reset"
                onClick={() => {
                  setSearch('');
                  setResultFilter('all');
                  setAnalysisFilter('all');
                }}
              >
                {t("library.resetFilters")}
              </button>
            )}
          </div>
        ) : (
          sections.map((section) => {
            if (rowsLeft <= 0) return null;
            const monthRecord = recordOf(section.games.map((game) => summaryOf(game).outcome));
            const hasRecord = section.games.some((game) => summaryOf(game).side);
            const collapsed = Boolean(section.key) && collapsedMonths.has(section.key);
            const shownGames = collapsed ? [] : section.games.slice(0, rowsLeft);
            rowsLeft -= shownGames.length;
            return (
              <section className="library-section" key={section.key || 'all'}>
                {section.title && (
                  <h3 className="library-month">
                    <button type="button" aria-expanded={!collapsed} onClick={() => toggleMonth(section.key)}>
                      {collapsed ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                      {section.title}
                      {sections.length > 1 && <small>{t(section.games.length !== 1 ? "library.countMany" : "library.countOne", { count: section.games.length })}{hasRecord ? ` · ${recordText(monthRecord)}` : ''}</small>}
                    </button>
                  </h3>
                )}
                {!collapsed && <div className="library-grid">{shownGames.map(renderRow)}</div>}
              </section>
            );
          })
        )}
      </div>
    </section>
  );
}
