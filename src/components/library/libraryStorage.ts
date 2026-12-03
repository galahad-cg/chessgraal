export type AnalysisFilter = 'all' | 'analyzed' | 'not-analyzed' | 'new' | 'noted';

export type LibraryFilters = { search: string; resultFilter: string; analysisFilter: AnalysisFilter; sortOrder: string };

export const FILTERS_KEY = 'chessgraal-library-filters-v1';
export const DEFAULT_FILTERS: LibraryFilters = { search: '', resultFilter: 'all', analysisFilter: 'all', sortOrder: 'newest' };

/** The filters survive a tab change (the panel is unmounted) and a reload. */
export function loadFilters(): LibraryFilters {
  try {
    const stored = JSON.parse(localStorage.getItem(FILTERS_KEY) ?? 'null');
    if (stored && typeof stored === 'object') return { ...DEFAULT_FILTERS, ...stored };
  } catch {
    /* unreadable value: default filters */
  }
  return DEFAULT_FILTERS;
}

export const COLLAPSED_MONTHS_KEY = 'chessgraal-library-collapsed-months-v1';

/** Months collapsed in the list, kept from one visit to the next. */
export function loadCollapsedMonths(): Set<string> {
  try {
    const stored = JSON.parse(localStorage.getItem(COLLAPSED_MONTHS_KEY) ?? 'null');
    if (Array.isArray(stored)) return new Set(stored.filter((title): title is string => typeof title === 'string'));
  } catch {
    /* unreadable value: everything is expanded */
  }
  return new Set();
}
