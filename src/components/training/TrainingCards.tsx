import { useEffect, useMemo, useState, type AnimationEvent, type CSSProperties, type ReactNode } from "react";
import { Download, Play, RotateCcw, ScanSearch } from "lucide-react";
import { useI18n } from "../../hooks/useI18n";
import { useSettings } from "../../hooks/useSettings";
import { useShownMedals } from "../../hooks/useShownMedals";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { cardPosition } from "../../lib/cardPosition";
import { DRILL_ROUNDS, favoritesToReview } from "../../lib/drill";
import { ENDGAME_FAMILIES, ENDGAME_SESSION_SIZE, loadEndgameState, type EndgameDrill, type EndgameFamily } from "../../lib/endgames";
import { loadFavorites } from "../../lib/favorites";
import { L } from "../../lib/hints/core";
import { familyMoves, familySide, loadOpeningLines, loadOpeningStudy, type BookLine, type OpeningGroup } from "../../lib/openingBook";
import { openingName } from "../../lib/openings";
import { REPERTOIRE_SESSION_SIZE } from "../../lib/repertoire";
import { TIMED_DURATION_MS, TIMED_MAX_ERRORS } from "../../lib/puzzleModes";
import { loadPuzzleState, pickPuzzles, puzzleToMove, PUZZLE_SESSION_SIZE, type Puzzle, type PuzzleState } from "../../lib/puzzles";
import { TACTIC_THEMES } from "../../lib/tacticThemes";
import { themeDoneToday, themeOfDay } from "../../lib/themeOfDay";
import { loadThreatReading, missedSignals } from "../../lib/threatReading";
import { linePositions, lineSteps, loadTrapProgress, TRAPS, trapPositions, trapSteps } from "../../lib/traps";
import { trapText } from "../../lib/trapsEn";
import type { ReviewMove } from "../../lib/types";
import { endgameCandidates, openingCandidates, trapCandidates, workshopOfDay, type DayKind } from "../../lib/workshopOfDay";
import ClassificationIcon from "../review/ClassificationIcon";
import { DayPagePicture } from "./DayPagePicture";
import DoneSeal from "./DoneSeal";
import { DRAWINGS, sessionDrawing, type DrawingId } from "./drawings";
import Medal from "./Medal";
import type { AtelierId } from "./trainingTabs";
import type { useDailyPuzzle } from "./useDailyPuzzle";

/**
 * Cards that open a session: a picture, a title, a line of facts. Only for entry points, the buttons of an exercise stay buttons.
 * Styles: `.play-card` in `styles/views/lazy.css`.
 */
/** `pairs`: equal launches under the cards, two by two at every width. */
export function PlayCards({ children, pairs }: { children: ReactNode; pairs?: ReactNode }) {
  return <div className="play-cards"><div className="play-cards-grid">{children}</div>{pairs && <div className="play-cards-grid is-pairs">{pairs}</div>}</div>;
}

type CardProps = {
  title: string;
  details: ReactNode;
  picture: ReactNode;
  /** Main card of the screen: full width, its call to action written on the launch button. */
  action?: string;
  /** Icon of that button when it does not launch a session. */
  icon?: ReactNode;
  state?: "solved" | "failed";
  /** The success is played on the card, once. */
  playing?: boolean;
  onPlayed?: () => void;
  disabled?: boolean;
  /** Pressed, the session is being drawn: a spinner on the launch button of the main card. */
  busy?: boolean;
  onStart: () => void;
  /** Second choice of the main card, a quiet button beside the launch one. */
  second?: { label: string; name: string; onClick: () => void };
};

export function PlayCard({ title, details, picture, action, icon, state, playing, onPlayed, disabled, busy, onStart, second }: CardProps) {
  // The glint is the last step of the success.
  const ended = (event: AnimationEvent) => { if (event.animationName === "play-card-glint") onPlayed?.(); };
  // Two buttons cannot nest: the card is then a plain box, and its launch button reaches over all of it.
  if (second) return <div className="play-card is-main has-second">
    <span className="play-card-art" aria-hidden="true"><span className="play-card-picture">{picture}</span></span>
    <div className="play-card-text">
      <span className="play-card-title">{title}</span>
      <span className="play-card-details">{details}</span>
      <div className="play-card-actions">
        <button type="button" className="play-card-action" aria-label={`${action} · ${title}`} onClick={onStart}><Play size={13} fill="currentColor" aria-hidden="true" />{action}</button>
        <button type="button" className="play-card-second" aria-label={second.name} onClick={second.onClick}>{second.label}</button>
      </div>
    </div>
  </div>;
  // Done for today: nothing left to launch, the card only states its result.
  if (state === "solved") return <div className="play-card is-done" data-state={state} data-playing={playing || undefined} onAnimationEnd={ended}>
    <span className="play-card-art" aria-hidden="true"><span className="play-card-picture">{picture}{playing && <span className="play-card-glint" />}</span></span>
    <span className="play-card-text">
      <span className="play-card-title">{title}</span>{" "}
      <span className="play-card-details">{details}</span>
    </span>
  </div>;
  return <button type="button" className={`play-card${action ? " is-main" : ""}`} data-state={state} disabled={disabled} aria-busy={busy || undefined} onClick={onStart}>
    <span className="play-card-art" aria-hidden="true">
      <span className="play-card-picture">{picture}</span>
      {!action && <span className="play-card-action is-round"><Play size={22} fill="currentColor" /></span>}
    </span>
    <span className="play-card-text">
      <span className="play-card-title">{title}</span>{" "}
      <span className="play-card-details">{details}</span>{" "}
      {action && <span className="play-card-action">{busy ? <span className="button-spinner" aria-hidden="true" /> : icon ?? <Play size={13} fill="currentColor" aria-hidden="true" />}{action}</span>}
    </span>
  </button>;
}

function usePieces() {
  return boardPiecesForTheme(useSettings().pieceTheme);
}

/** Three pieces of the chosen set, standing on a board: left, right, then the large one in front, with the verdict of its move (`verdict`) as on the board of the Review. */
function PiecesPicture({ show, verdict }: { show: readonly string[]; verdict?: string }) {
  const pieces = usePieces();
  return <><span className="play-card-ground"><span className="play-card-floor" /></span>{show.map((piece, index) => <span key={piece} className="play-card-piece">{pieces[piece]?.()}{verdict && index === show.length - 1 && <span className={`review-square-verdict ${verdict}`}><ClassificationIcon classification={verdict} /></span>}</span>)}</>;
}

const square = (col: number, row: number) => ({ "--col": col, "--row": row }) as CSSProperties;

/** A position; `solution`: the move played on it, `view`: the side it is seen from, by default the side to move. */
function PositionPicture({ fen, solution, view }: { fen: string | null; solution?: string; view?: "w" | "b" }) {
  const pieces = usePieces();
  const position = useMemo(() => fen ? cardPosition(fen, solution, view) : null, [fen, solution, view]);
  const move = position?.move;
  return <span className="play-card-board" data-top-left={position?.topLeftLight === false ? "dark" : "light"} style={{ "--focus": position?.focus ?? 0, "--focus-row": position?.focusRow ?? 0 } as CSSProperties}>
    {move && <><span className="play-card-square is-from" style={square(move.col + move.fromCol, move.row + move.fromRow)} /><span className="play-card-square is-to" style={square(move.col, move.row)} /></>}
    {position?.pieces.map(({ square: name, piece, col, row }) => <span key={name} className={`play-card-square${move?.square === name ? " is-moved" : ""}`}
      style={{ ...square(col, row), ...(move?.square === name ? { "--from-col": move.fromCol, "--from-row": move.fromRow } : {}) } as CSSProperties}>{pieces[piece]?.()}</span>)}
  </span>;
}

/** The twelve pieces of a set, each shown once over the four workshops, no kind twice on a card but the two kings of an endgame; the last one stands in front. */
const SESSIONS: Record<AtelierId, { title: () => string; details: () => string; pieces: readonly string[] }> = {
  puzzles: { title: () => L("Problèmes", "Puzzles"), details: () => L(`${PUZZLE_SESSION_SIZE} exercices\u00a0variés de\u00a0ton\u00a0niveau`, `${PUZZLE_SESSION_SIZE} mixed exercises, at your level`), pieces: ["bR", "wQ", "wN"] },
  openings: {
    title: () => L("Ouvertures", "Openings"), pieces: ["bN", "wB", "wP"],
    details: () => loadFavorites().openings.length > 0
      ? L(`${DRILL_ROUNDS} exercices\u00a0au\u00a0hasard parmi\u00a0tes\u00a0favoris`, `${DRILL_ROUNDS} random\u00a0exercises from\u00a0your\u00a0favourites`)
      : L(`${DRILL_ROUNDS} exercices au hasard`, `${DRILL_ROUNDS} random exercises`),
  },
  traps: { title: () => L("Pièges", "Traps"), details: () => L(`${DRILL_ROUNDS} exercices au hasard`, `${DRILL_ROUNDS} random exercises`), pieces: ["bQ", "bB", "wR"] },
  finales: { title: () => L("Finales", "Endgames"), details: () => L(`${ENDGAME_SESSION_SIZE} exercices, selon tes progrès`, `${ENDGAME_SESSION_SIZE} exercises, based on your progress`), pieces: ["bP", "bK", "wK"] },
};

/** Session of a workshop (drawn at random for the openings and traps, from the level and the reviews for the puzzles and endgames), or the paused one under its own name and drawing (`paused`: “4/10”), which can be abandoned. */
export function SessionCard({ workshop, name, paused, disabled, onStart, onAbandon }: { workshop: AtelierId; name?: string; paused?: string; disabled?: boolean; onStart: () => void; onAbandon?: () => void }) {
  const { t } = useI18n();
  const { title, details, pieces } = SESSIONS[workshop];
  return <PlayCard title={(paused && name) || title()} picture={paused && name ? <ThemeMedalPicture name={name} fallback={<ObjectPicture id={sessionDrawing(name) ?? (workshop === "finales" ? "endgame" : "puzzle")} />} /> : <PiecesPicture show={pieces} />} disabled={disabled} onStart={onStart}
    second={onAbandon && { label: t("training.abandonConfirm"), name: t("training.abandon"), onClick: onAbandon }}
    details={paused ? `${L("Séance en pause", "Paused session")} · ${paused}` : details()}
    action={paused ? L("Reprendre", "Resume") : L("Commencer", "Start")} />;
}

/** The same session offered beside a more important step (the import of a first game): a small card with the drawing of the workshop, no launch button of its own. */
export function WorkshopCard({ workshop, onStart }: { workshop: "puzzles" | "traps"; onStart: () => void }) {
  const { title, details } = SESSIONS[workshop];
  return <PlayCard title={title()} details={details()} picture={<ObjectPicture id={workshop === "puzzles" ? "puzzle" : "trap"} />} onStart={onStart} />;
}

const MISTAKE_PIECES = ["bP", "bR", "wB"];

/** Session on the mistakes of the player's own games, or the paused one under its own name and drawing. */
export function MistakesCard({ count, name, paused, busy, onStart, onAbandon }: { count: number; name?: string | null; paused?: string | null; busy?: boolean; onStart: () => void; onAbandon: () => void }) {
  const { t } = useI18n();
  const drawing = paused && name ? sessionDrawing(name) : null;
  return <PlayCard title={(paused && name) || t("training.mistakes")} busy={busy} onStart={onStart}
    picture={drawing && name ? <ThemeMedalPicture name={name} fallback={<ObjectPicture id={drawing} />} /> : <PiecesPicture show={MISTAKE_PIECES} verdict="blunder" />}
    second={paused ? { label: t("training.abandonConfirm"), name: t("training.abandon"), onClick: onAbandon } : undefined}
    details={paused ? `${L("Séance en pause", "Paused session")} · ${paused}` : L(`${count} position${count > 1 ? "s" : ""} à\u00a0rejouer, tirée${count > 1 ? "s" : ""} de\u00a0tes\u00a0parties`, `${count} position${count > 1 ? "s" : ""} to\u00a0replay, from\u00a0your\u00a0games`)}
    action={paused ? L("Reprendre", "Resume") : L("Commencer", "Start")} />;
}

/** The same card before there is any mistake to replay: it asks for a first game, or for the analysis of the `waiting` imported ones (the `latest` of them if there are more). */
export function FirstGamesCard({ waiting, latest, busy, onStart }: { waiting: number; latest: boolean; busy?: boolean; onStart: () => void }) {
  const { t } = useI18n();
  const what = waiting === 0 ? L("Importe\u00a0une\u00a0partie", "Import a\u00a0game") : waiting === 1 ? L("Analyse ta partie", "Analyse your game")
    : latest ? L(`Analyse tes ${waiting} dernières parties`, `Analyse your last ${waiting} games`) : L(`Analyse tes ${waiting} parties`, `Analyse your ${waiting} games`);
  return <PlayCard title={t("training.mistakes")} picture={<PiecesPicture show={MISTAKE_PIECES} verdict="blunder" />} busy={busy} disabled={busy} onStart={onStart}
    details={`${what}${L("\u00a0: tes erreurs deviendront des\u00a0exercices", ": your mistakes will\u00a0become exercises")}`}
    icon={waiting ? <ScanSearch size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
    action={busy ? L("Analyse en cours…", "Analysing…") : waiting ? L("Analyser", "Analyse") : L("Importer", "Import")} />;
}

function ObjectPicture({ id }: { id: DrawingId }) {
  return <svg className="play-card-object" viewBox="0 0 100 100"><g className="drawing">{DRAWINGS[id]}</g></svg>;
}

/** Picture of a paused session on a theme, the only medal among the cards: the one held for it, which carries its drawing, else `fallback`. */
function ThemeMedalPicture({ name, fallback }: { name: string; fallback: ReactNode }) {
  const shownMedal = useShownMedals();
  const theme = TACTIC_THEMES.find(({ label }) => label === name)?.id;
  const medal = theme ? shownMedal(theme, loadPuzzleState().themes[theme]?.medal ?? null) : null;
  return medal ? <span className="play-card-object"><Medal symbol={theme} medal={medal} /></span> : fallback;
}

/** Where the session of a small card stopped (“4/10”): the card resumes it. */
const pausedLine = (step: string) => `${L("En pause", "Paused")} · ${step}`;

/** Mistakes of the player's games in one phase. */
export function PhaseCard({ phase, count, paused, disabled, onStart }: { phase: "opening" | "endgame"; count: number; paused?: string | null; disabled?: boolean; onStart: () => void }) {
  const { t } = useI18n();
  return <PlayCard title={t(`training.focus.${phase}`)} picture={<ObjectPicture id={phase} />} disabled={disabled} onStart={onStart}
    details={paused ? pausedLine(paused) : L(`${count} position${count > 1 ? "s" : ""} à\u00a0rejouer`, `${count} position${count > 1 ? "s" : ""} to\u00a0replay`)} />;
}

/** Random session on one family of endgames. */
export function EndgameFamilyCard({ id, label, count, paused, disabled, onStart }: { id: EndgameFamily; label: string; count: number; paused?: string | null; disabled?: boolean; onStart: () => void }) {
  const drills = Math.min(ENDGAME_SESSION_SIZE, count);
  return <PlayCard title={label} picture={<ObjectPicture id={id} />} disabled={disabled} onStart={onStart}
    details={paused ? pausedLine(paused) : L(`${drills} exercice${drills > 1 ? "s" : ""}`, `${drills} exercise${drills > 1 ? "s" : ""}`)} />;
}

/** The first move of each side that tells a group: piece, column from the a-file, row from the sixth rank. */
const GROUP_MOVES: Record<OpeningGroup, readonly (readonly [piece: string, col: number, row: number])[]> = {
  open: [["wP", 4, 2], ["bP", 4, 1]], "semi-open": [["wP", 4, 2], ["bP", 2, 1]],
  closed: [["wP", 3, 2], ["bP", 3, 1]], "semi-closed": [["wP", 3, 2], ["bN", 5, 0]],
};

/** The centre of the board, close up: only the moves just played, large enough to be read on a small card. */
function CentrePicture({ group }: { group: OpeningGroup }) {
  const pieces = usePieces();
  const moves = GROUP_MOVES[group];
  return <span className="play-card-centre"><span className="play-card-board" data-top-left="light">
    {moves.map(([piece, col, row]) => <span key={piece} className="play-card-square" style={square(col, row)}>{pieces[piece]?.()}</span>)}
  </span></span>;
}

/** Random session on the main openings of one group. */
export function OpeningGroupCard({ id, label, moves, disabled, onStart }: { id: OpeningGroup; label: string; moves: string; disabled?: boolean; onStart: () => void }) {
  return <PlayCard title={label} picture={<CentrePicture group={id} />} disabled={disabled} onStart={onStart} details={moves} />;
}

/** The player's own opening moves, from memory. */
export function RepertoireCard({ lines, disabled, onStart }: { lines: number; disabled?: boolean; onStart: () => void }) {
  const { t } = useI18n();
  const count = Math.min(REPERTOIRE_SESSION_SIZE, lines);
  return <PlayCard title={t("rep.title")} picture={<ObjectPicture id="repertoire" />} disabled={disabled} onStart={onStart}
    details={L(`${count} position${count > 1 ? "s" : ""} de\u00a0mémoire`, `${count} position${count > 1 ? "s" : ""} from\u00a0memory`)} />;
}

/** A success not played yet: “waiting” while a window covers the card (it still looks to do), then “playing”. */
type Success = "waiting" | "playing";

/** Line of a card done today: the seal says it, the word is only read aloud. */
const DoneLine = ({ word, children }: { word: string; children: ReactNode }) => <span className="is-status"><DoneSeal /><span className="sr-only">{word}{", "}</span><span>{children}</span></span>;

/**
 * Problem of the day. It never names the theme nor points at the move. `success`: just solved.
 */
export function DailyPuzzleCard({ daily, busy, success, onPlayed, onLaunch }: {
  daily: ReturnType<typeof useDailyPuzzle>; busy: boolean; success?: Success; onPlayed: () => void; onLaunch: (move: ReviewMove) => void;
}) {
  const { move, rating, streak } = daily;
  const status = success === "waiting" ? "todo" : daily.status;
  const days = streak > 0 && <span>{L(`série de ${streak} jour${streak > 1 ? "s" : ""}`, `${streak}-day streak`)}</span>;
  return <PlayCard title={L("Problème du jour", "Daily puzzle")} state={status === "todo" ? undefined : status} playing={success === "playing"} onPlayed={onPlayed}
    picture={status === "todo" ? <DayPagePicture kind="puzzle" /> : <PositionPicture fen={move?.fenBefore ?? null} solution={status === "solved" ? move?.bestUci ?? undefined : undefined} />}
    details={status === "failed" ? <span><RotateCcw size={13} aria-hidden="true" />{L("Raté, il reviendra en révision", "Missed, it will come back for review")}</span>
      // Solved today, the streak is at least one day.
      : status === "solved" ? <DoneLine word={L("Réussi", "Solved")}>{L(`Série de ${streak} jour${streak > 1 ? "s" : ""}`, `${streak}-day streak`)}</DoneLine>
      : <><span>{rating ? L(`Niveau ${rating}`, `Level ${rating}`) : "…"}</span>{" "}{days}</>}
    disabled={!move || busy} onStart={() => move && onLaunch(move)} />;
}

/** Theme of the day: a session on the player's weakest theme. None for a newcomer, there is no weakness to point at yet. */
export function ThemeDayCard({ bank, state, busy, pausedAt, onStart }: { bank: Puzzle[] | null; state: PuzzleState; busy: boolean; pausedAt: (name: string) => string | null; onStart: (moves: ReviewMove[], name: string) => void }) {
  const pick = useMemo(() => {
    if (!bank || state.log.length === 0) return null;
    const known = new Set(bank.map(({ theme }) => theme));
    return themeOfDay(TACTIC_THEMES.map(({ id }) => id).filter((id) => known.has(id)), state.themes, missedSignals(loadThreatReading().log));
  }, [bank, state]);
  if (!bank || !pick) return null;
  const name = TACTIC_THEMES.find(({ id }) => id === pick.theme)?.label ?? pick.theme;
  const played = themeDoneToday(state.log, pick), done = played >= PUZZLE_SESSION_SIZE;
  const step = pausedAt(name);
  const start = () => onStart(pickPuzzles(bank, state, { theme: pick.theme, missed: missedSignals(loadThreatReading().log) }).flatMap((puzzle) => puzzleToMove(puzzle) ?? []), name);
  return <PlayCard title={L("Thème du jour", "Theme of the day")} state={done ? "solved" : undefined} picture={<DayPagePicture kind={pick.theme} />} disabled={busy} onStart={start}
    details={done ? <DoneLine word={L("Fait", "Done")}>{name}</DoneLine> : <><span>{name}</span>{" "}<span className="is-status">{step ? pausedLine(step) : `${played} / ${PUZZLE_SESSION_SIZE}`}</span></>} />;
}

/** Time trial (puzzle rush). */
export function PuzzleRushCard({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  return <PlayCard title={L("Contre la montre", "Puzzle rush")} picture={<ObjectPicture id="rush" />} disabled={busy} onStart={onStart}
    details={L(`${TIMED_DURATION_MS / 60_000} minutes, ${TIMED_MAX_ERRORS} erreurs`, `${TIMED_DURATION_MS / 60_000} minutes, ${TIMED_MAX_ERRORS} mistakes`)} />;
}

export const dayLabel = (kind: DayKind) => kind === "opening" ? L("Ouverture du jour", "Opening of the day") : kind === "trap" ? L("Piège du jour", "Trap of the day") : L("Finale du jour", "Endgame of the day");

type DayPicture = { name: string; fen: string | null; solution?: string; view?: "w" | "b" };

/** The opening after its own moves, seen from the side that plays it. */
function openingPicture(id: string, lines: readonly BookLine[] | null): DayPicture {
  const name = openingName(id), moves = lines ? familyMoves(lines, id) : [];
  if (!moves.length) return { name, fen: null };
  const steps = lineSteps(moves), last = steps[steps.length - 1];
  return { name, fen: linePositions(moves)[moves.length - 1], solution: last.uci, view: familySide({ id, lines: [{ eco: "", name: id, moves }], variations: [] }) };
}

/** The trap once the opponent has made the mistake, before the punishment; its last move once done. */
function trapPicture(id: string, solved: boolean): DayPicture {
  const trap = TRAPS.find((entry) => entry.id === id)!, last = trap.moves.length - 1;
  return { name: trapText(trap).name, fen: trapPositions(trap)[solved ? last : trap.mistakePly + 1], solution: solved ? trapSteps(trap)[last].uci : undefined, view: trap.side };
}

/** Opening, trap or endgame of the day; `drills`: the endgame bank, null while it loads. */
export function WorkshopDayCard({ kind, drills = null, busy, success, onPlayed, onStart }: {
  kind: DayKind; drills?: EndgameDrill[] | null; busy: boolean; success?: Success; onPlayed: () => void; onStart: (id: string) => void;
}) {
  const [lines, setLines] = useState<BookLine[] | null>(null);
  useEffect(() => { if (kind === "opening") loadOpeningLines().then(setLines).catch(() => { /* The card keeps an empty board. */ }); }, [kind]);
  // Read at every render: the screen renders again at the end of a session or a run, and that is when the result changes.
  const pick = workshopOfDay(kind, kind === "opening" ? openingCandidates(loadOpeningStudy()) : kind === "trap" ? trapCandidates(loadTrapProgress()) : endgameCandidates(drills ?? [], loadEndgameState()));
  const solved = pick?.status === "solved";
  const status = solved && success === "waiting" ? "todo" : pick?.status ?? "todo";
  const drill = drills?.find(({ id }) => id === pick?.id);
  const shown: DayPicture = !pick ? { name: "…", fen: null } : kind === "opening" ? openingPicture(pick.id, lines) : kind === "trap" ? trapPicture(pick.id, status === "solved")
    // The title of an endgame is often its answer (“Get in front of the pawn”): its family until it is played, as in the exercise.
    : { name: (status === "todo" ? ENDGAME_FAMILIES.find(({ id }) => id === drill?.family)?.label : drill?.title) ?? "…", fen: drill?.fen ?? null, solution: status === "solved" ? drill?.pv[0] : undefined };
  return <PlayCard title={dayLabel(kind)} state={status === "todo" ? undefined : status} playing={solved && success === "playing"} onPlayed={onPlayed}
    picture={status === "todo" ? <DayPagePicture kind={kind} /> : <PositionPicture fen={shown.fen} solution={shown.solution} view={shown.view} />}
    details={status === "solved" ? <DoneLine word={kind === "trap" ? L("Réussi", "Done") : L("Réussie", "Done")}>{shown.name}</DoneLine>
      : <><span>{shown.name}</span>{" "}{status === "failed" && <span className="is-status"><RotateCcw size={13} aria-hidden="true" />{L("À revoir", "To review")}</span>}</>}
    disabled={!pick || busy} onStart={() => pick && onStart(pick.id)} />;
}

/** “My favourites”: a series on the favourite openings and traps, offered only when there are favourites. */
export function FavoritesCard({ onStart }: { onStart: () => void }) {
  const favorites = loadFavorites();
  if (favorites.openings.length + favorites.traps.length === 0) return null;
  const due = favoritesToReview(favorites, loadOpeningStudy(), loadTrapProgress(), Date.now());
  return <PlayCard title={L("Mes favoris", "My favourites")} picture={<ObjectPicture id="favorites" />} onStart={onStart}
    details={<><span>{L(`${DRILL_ROUNDS} exercices`, `${DRILL_ROUNDS} exercises`)}</span>{" "}<span>{due ? L(`${due} à revoir`, `${due} to review`) : L("tout est appris", "all learned")}</span></>} />;
}
