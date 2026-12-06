import { isTouchDevice } from "./analysisDepth";
import { isBoardPieceTheme, migratePieceTheme, type BoardPieceTheme } from "./boardPieces";

const REVIEW_SETTINGS_KEY = "chessgraal-review-settings-v1";

/** Appearance of Galahad, the training coach: ringed eye or robot knight head. */
export const COACH_STYLE_OPTIONS = [
  { value: "cyber", label: "Par défaut" },
  { value: "merlin", label: "Œil de Merlin" },
] as const;
/** Colour theme of the application (--c-* variables in styles/). */
export const APP_THEME_OPTIONS = [
  { value: "sienne", label: "Sienne sombre (par défaut)", short: "Sienne" },
  { value: "clair", label: "Sienne clair", short: "Sienne" },
  { value: "broceliande", label: "Brocéliande sombre", short: "Brocéliande" },
  { value: "broceliande-clair", label: "Brocéliande clair", short: "Brocéliande" },
  { value: "tokyo", label: "Tokyo Night (sombre)", short: "Tokyo Night" },
] as const;
/** Light-background themes (the « clair » value is that of Light Sienna, kept as it is for the settings already saved). */
export const LIGHT_APP_THEMES: readonly string[] = ["clair", "broceliande-clair"];
export const isLightAppTheme = (value: string): boolean => LIGHT_APP_THEMES.includes(value);
/** Old keys saved in the browser, before the chivalric names. */
const LEGACY_APP_THEMES: Record<string, string> = { tournoi: "sienne", vert: "broceliande" };
const LEGACY_COACH_STYLES: Record<string, string> = { eye: "merlin" };
const migrated = (legacy: Record<string, string>, value: unknown): unknown => (typeof value === "string" ? legacy[value] ?? value : value);
export type AppTheme = (typeof APP_THEME_OPTIONS)[number]["value"];
export const isAppTheme = (value: unknown): value is AppTheme => APP_THEME_OPTIONS.some((option) => option.value === value);

export type CoachStyle = (typeof COACH_STYLE_OPTIONS)[number]["value"];
export const isCoachStyle = (value: unknown): value is CoachStyle => COACH_STYLE_OPTIONS.some((option) => option.value === value);

export type ReviewSettings = {
  /** Arrows on the board (best moves, refutation) in the Review and the exercises. */
  showArrows: boolean;
  /** Review (Sienne themes): last-move squares take the colour of the move’s badge (green, blue, orange, red…). Off by default: one calm tint. */
  verdictSquares: boolean;
  showBoardSounds: boolean;
  /** Keyboard tips displayed under the variations and in the position editor. */
  showTips: boolean;
  pieceTheme: BoardPieceTheme;
  coachStyle: CoachStyle;
  /** Galahad comments on the Review and Position; in the exercises, only his avatar and name disappear, not the messages. */
  showCoach: boolean;
  /** Galahad reads his bubbles aloud (the browser's speech synthesis). */
  coachVoice: boolean;
  /** Review: Galahad, the best-move arrows and the variations also follow the opponent's moves. Unticked, they cover only the player's moves (the red arrows stay). */
  opponentMoves: boolean;
  appTheme: AppTheme;
  /** Phone: evaluation bar to the left of the board (vertical) or at the very top of the screen (horizontal). */
  evalBarPosition: "left" | "top";
  /** Evaluation bar displayed (Review, exercises, Position); unticked, it disappears everywhere. */
  showEvalBar: boolean;
  /** Phone: Review in « Hide the moves » mode (on a large screen, the button stays in the page). */
  hideMoves: boolean;
  /** Number of Stockfish lines (and arrows) in the Review. */
  bestLines: 1 | 2 | 3 | 4 | 5;
  /** Backup reminder banner (list of games). */
  backupReminder: boolean;
  /** Android: daily training notification, at the time `trainingReminderTime` (« HH:MM »). */
  trainingReminder: boolean;
  trainingReminderTime: string;
};

const DEFAULT_SETTINGS: ReviewSettings = {
  showArrows: true,
  verdictSquares: false,
  showBoardSounds: true,
  showTips: true,
  pieceTheme: "excalibur",
  coachStyle: "cyber",
  showCoach: true,
  coachVoice: true,
  opponentMoves: true,
  appTheme: "sienne",
  evalBarPosition: "top",
  showEvalBar: true,
  hideMoves: false,
  bestLines: 3,
  backupReminder: true,
  trainingReminder: true,
  trainingReminderTime: "12:00",
};

/** Touch screen: 2 Stockfish lines by default (instead of 3), modest phones computing more slowly. */
const defaultBestLines = (): 2 | 3 => (isTouchDevice() ? 2 : 3);

function readStored():Record<string, unknown> | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(REVIEW_SETTINGS_KEY) ?? "null");
    return saved && typeof saved === "object" ? (saved as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Review settings. */
export function loadReviewSettings(): ReviewSettings {
  const saved = readStored();
  if (!saved) return { ...DEFAULT_SETTINGS, bestLines: defaultBestLines() };
  const pieceTheme = migratePieceTheme(saved.pieceTheme);
  const coachStyle = migrated(LEGACY_COACH_STYLES, saved.coachStyle);
  const appTheme = migrated(LEGACY_APP_THEMES, saved.appTheme);
  return {
    verdictSquares: typeof saved.verdictSquares === "boolean" ? saved.verdictSquares : DEFAULT_SETTINGS.verdictSquares,
    showBoardSounds: typeof saved.showBoardSounds === "boolean" ? saved.showBoardSounds : DEFAULT_SETTINGS.showBoardSounds,
    showTips: typeof saved.showTips === "boolean" ? saved.showTips : DEFAULT_SETTINGS.showTips,
    pieceTheme: isBoardPieceTheme(pieceTheme) ? pieceTheme : DEFAULT_SETTINGS.pieceTheme,
    showArrows: typeof saved.showArrows === "boolean" ? saved.showArrows : DEFAULT_SETTINGS.showArrows,
    coachStyle: isCoachStyle(coachStyle) ? coachStyle : DEFAULT_SETTINGS.coachStyle,
    // Galahad can no longer be turned off: an old « Comments » setting at false is ignored.
    showCoach: true,
    coachVoice: typeof saved.coachVoice === "boolean" ? saved.coachVoice : DEFAULT_SETTINGS.coachVoice,
    opponentMoves: typeof saved.opponentMoves === "boolean" ? saved.opponentMoves : DEFAULT_SETTINGS.opponentMoves,
    appTheme: isAppTheme(appTheme) ? appTheme : DEFAULT_SETTINGS.appTheme,
    evalBarPosition: saved.evalBarPosition === "left" ? "left" : "top",
    showEvalBar: typeof saved.showEvalBar === "boolean" ? saved.showEvalBar : DEFAULT_SETTINGS.showEvalBar,
    hideMoves: typeof saved.hideMoves === "boolean" ? saved.hideMoves : DEFAULT_SETTINGS.hideMoves,
    bestLines: saved.bestLines === 1 || saved.bestLines === 2 || saved.bestLines === 3 || saved.bestLines === 4 || saved.bestLines === 5 ? saved.bestLines : defaultBestLines(),
    backupReminder: typeof saved.backupReminder === "boolean" ? saved.backupReminder : DEFAULT_SETTINGS.backupReminder,
    trainingReminder: typeof saved.trainingReminder === "boolean" ? saved.trainingReminder : DEFAULT_SETTINGS.trainingReminder,
    // « 19:00 » was the old default setting, judged too late: it moves to noon.
    trainingReminderTime: typeof saved.trainingReminderTime === "string" && /^\d{1,2}:\d{2}$/.test(saved.trainingReminderTime) && saved.trainingReminderTime !== "19:00" ? saved.trainingReminderTime : DEFAULT_SETTINGS.trainingReminderTime,
  };
}

export function saveReviewSettings(settings: ReviewSettings): void {
  try {
    localStorage.setItem(REVIEW_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Optional local preferences.
  }
}

