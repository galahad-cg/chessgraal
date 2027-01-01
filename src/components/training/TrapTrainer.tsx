import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import WorkshopHeading from "./WorkshopHeading";
import MasteryHeading from "./MasteryHeading";
import { DrillStage } from "./DrillStage";
import { Play, RotateCcw } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import AccessibleChessboard from "../board/AccessibleChessboard";
import { GameThumbSprite } from "../board/GameThumb";
import TrapThumb from "./TrapThumb";
import FoldedGroup from "./FoldedGroup";
import { CentrePicture } from "./TrainingCards";
import { MoveStripBar, lineStripItems } from "../MoveStrip";
import CoachSays from "./CoachSays";
import HintButton from "./HintButton";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { useSettings } from "../../hooks/useSettings";
import { useBoardSound } from "../../hooks/useBoardSound";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, canDragSideToMove } from "../../lib/boardTheme";
import { soundKindForMove } from "../../lib/boardSound";
import { useMateReaction } from "../../hooks/useMateReaction";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { VerdictBadge } from "../review/BoardOverlays";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles, moveHintSquareStyles } from "../../lib/lastMove";
import { isTypingTarget } from "../../lib/keyboard";
import { L } from "../../lib/hints/core";
import { givenMove } from "../../lib/hints/moveIdea";
import { paradeNote, trapText } from "../../lib/trapsEn";
import { DRILL_ROUNDS, trapKnown, trapToReview } from "../../lib/drill";
import { TRAPS, linePositions, lineSteps, loadTrapProgress, numberedMove, paradeLine, recordTrapResult, userMoveCount, userParity, variantLine, type Trap, type TrapVariant } from "../../lib/traps";
import { frenchSan } from "../../lib/reviewFormat";
import { START_FEN } from "../../lib/fenEditor";
import { withPieceReturn } from "../../lib/pieceReturn";
import ChoiceChips from "../ChoiceChips";
import CutRow from "../CutRow";
import SearchField from "../SearchField";
import FavoriteButton from "./FavoriteButton";
import { useSettledFavorites } from "../../hooks/useSettledFavorites";
import { useSessionState } from "../../hooks/useSessionState";
import { openingGroup, type OpeningGroup } from "../../lib/openingBook";
import { searchMatches } from "../../lib/plainText";
import MyTraining, { FavoritesNote, OPENING_GROUPS, type AutoStart, type Scope } from "./MyTraining";
import { loadFavorites, toggleTrapFavorite } from "../../lib/favorites";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";
import { recordPractice } from "./trainingSessions";

type Mode = "learn" | "practice";
/** `line`: the line in progress (the trap's, or its variation once the opponent has varied); `varied`: the variation reply played, if any; `switched`: another line was chosen in discovery; `planned`: the variation drawn for this practice run (null: the main line). */
type Session = { trap: Trap; mode: Mode; line: string[]; varied: string | null; ply: number; errors: number; hint: 0 | 1 | 2; view: number; recorded: boolean; switched?: boolean; planned: TrapVariant | null };

/** Delay before Black's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
const goalLabel = (trap: Trap) => (trap.goal === "mat" ? L(`Mat en ${userMoveCount(trap)} coup(s)`, `Mate in ${userMoveCount(trap)} move(s)`) : trap.goal === "dame" ? L("Gain de la dame", "Win the queen") : L("Gain d’une pièce", "Win a piece"));
const goalWon = (trap: Trap) => (trap.goal === "mat" ? L("Échec et mat !", "Checkmate!") : trap.goal === "dame" ? L("Dame gagnée !", "Queen won!") : L("Pièce gagnée !", "Piece won!"));
const camp = (side: "w" | "b") => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));

/** Opening traps: we discover the line, then replay White's moves from memory (Black replies on its own). `stage`: location of the shared board. */

export default function TrapTrainer({ stage = null, busy = false, autoStart = null, onStarted, onBack, onRunChange, actions }: { /** Launch buttons of the workshop, on a phone only. */ actions?: ReactNode; stage?: HTMLElement | null; busy?: boolean; /** The hub asks for a mixed series of traps to start straight away; `onStarted` says the request was taken. */ autoStart?: AutoStart | null; onStarted?: () => void; onBack?: (back: { label: string; go: () => void } | null) => void; onRunChange?: (running: boolean) => void }) {
  const settings = useSettings();
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const [progress, setProgress] = useState(loadTrapProgress);
  const [favorites, setFavorites] = useState(loadFavorites);
  const [openGroups, setOpenGroups] = useSessionState<Set<OpeningGroup>>("trap-groups-open", new Set());
  const toggleGroup = (id: OpeningGroup) => setOpenGroups((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const [search, setSearch] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [drilling, setDrilling] = useState<false | Scope>(false);
  // The list keeps its order while stars are given or removed (see useSettledFavorites).
  const listed = useSettledFavorites(favorites, `${search}|${drilling ? 1 : 0}|${session ? 1 : 0}`);
  useEffect(() => {
    if (!autoStart) return;
    onStarted?.();
    const trap = typeof autoStart === "string" ? undefined : TRAPS.find(({ id }) => id === autoStart.id);
    setDrilling(typeof autoStart === "string" ? autoStart : false);
    if (trap) begin(trap, "practice"); else setSession(null);
  }, [autoStart, onStarted]); // eslint-disable-line react-hooks/exhaustive-deps
  const [message, setMessage] = useState<string | null>(null);
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  const { playBoardSound } = useBoardSound(true, 1.0);

  const steps = useMemo(() => (session ? lineSteps(session.line) : []), [session?.line]); // eslint-disable-line react-hooks/exhaustive-deps
  const fens = useMemo(() => (session ? linePositions(session.line) : []), [session?.line]); // eslint-disable-line react-hooks/exhaustive-deps
  const practicing = session?.mode === "practice";
  const finished = Boolean(session && practicing && session.ply >= session.line.length);
  const userTurn = Boolean(practicing && session && !finished && session.ply % 2 === userParity(session.trap));
  const shownIndex = session ? (practicing ? session.ply : session.view) : 0;
  const shownFen = session ? fens[shownIndex] : START_FEN;

  // Automatic reply from the opponent, who leaves the main line where the drawn variation does.
  useEffect(() => {
    if (!session || session.mode !== "practice" || session.ply % 2 === userParity(session.trap) || session.ply >= session.line.length) return;
    const timer = window.setTimeout(() => {
      const chosen = session.planned?.ply === session.ply ? session.planned : null;
      const line = chosen ? variantLine(session.trap, chosen) : session.line;
      const played = chosen ? lineSteps(line)[session.ply] : steps[session.ply];
      playBoardSound(soundKindForMove(played.san));
      setSession((current) => (current && current.ply === session.ply ? { ...current, line, varied: chosen ? played.san : current.varied, ply: current.ply + 1 } : current));
    }, REPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [session, steps, playBoardSound]);

  // End of line: the result is kept only once.
  useEffect(() => {
    if (!session || !finished || session.recorded) return;
    setProgress(recordTrapResult(session.trap.id, session.errors === 0));
    recordPractice(session.errors === 0);
    setSession((current) => (current ? { ...current, recorded: true } : current));
  }, [session, finished]);

  useEffect(() => { clearAnnotations(); }, [shownFen, clearAnnotations]);

  const running = Boolean(session) || Boolean(drilling);
  useEffect(() => { onRunChange?.(running); return () => onRunChange?.(false); }, [running, onRunChange]);

  // Phone: the back arrow is in the bottom bar (Training tab), not in the screen.
  const inSession = Boolean(session);
  const stepRef = useRef<(delta: number) => void>(() => {});
  const leaveRef = useRef(() => {});
  const actionsRef = useRef<HTMLDivElement>(null);
  useActionShortcuts(actionsRef);
  leaveRef.current = () => setSession(null);
  useEffect(() => {
    onBack?.(inSession ? { label: L("Pièges", "Traps"), go: () => leaveRef.current() } : null);
    return () => onBack?.(null);
  }, [inSession, onBack]);

  // Discovery: ← / → browse the line like the “‹ ›” buttons.
  useEffect(() => {
    if (!session || session.mode !== "learn") return;
    const total = session.line.length;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if (event.key === "ArrowLeft" && session.view > 0) {
        event.preventDefault();
        playBoardSound("move");
        setSession({ ...session, view: session.view - 1 });
      } else if (event.key === "ArrowRight" && session.view < total) {
        event.preventDefault();
        playBoardSound(soundKindForMove(steps[session.view].san));
        setSession({ ...session, view: session.view + 1 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, steps, playBoardSound]);

  // Situation message: Black's mistake is flagged as soon as it is played.
  useEffect(() => {
    if (!session || session.mode !== "practice") { setMessage(null); return; }
    const { trap, ply, line } = session;
    if (ply > trap.mistakePly && ply <= trap.mistakePly + 1 && ply < line.length) setMessage(L(`Les ${camp(trap.side === "w" ? "b" : "w")} ont joué ${steps[trap.mistakePly].san}? : le piège est tendu. Continue !`, `${camp(trap.side === "w" ? "b" : "w")} played ${steps[trap.mistakePly].san}?: the trap is set. Keep going!`));
    else if (ply === 0) setMessage(null);
  }, [session?.ply, session?.trap]); // eslint-disable-line react-hooks/exhaustive-deps

  function begin(trap: Trap, mode: Mode) {
    // Each practice run draws its line: the main one or one of the variations, all as likely.
    const replies = [null, ...(trap.variants ?? [])];
    const planned = replies[Math.floor(Math.random() * replies.length)];
    setSession({ trap, mode, line: trap.moves, varied: null, ply: 0, errors: 0, hint: 0, view: 0, recorded: false, planned });
    setMessage(null);
  }

  function play(from: string, to: string): boolean {
    if (!session || !userTurn) return false;
    const expected = steps[session.ply];
    if (from === expected.from && to === expected.to) {
      setMessage(null);
      playBoardSound(soundKindForMove(expected.san));
      setSession({ ...session, ply: session.ply + 1, hint: 0 });
      return true;
    }
    setMessage(L("Ce n’est pas le coup du piège. Réfléchis à ce qui fait mal à l’adversaire, ou demande un indice.", "That is not the trap move. Think about what hurts your opponent, or ask for a hint."));
    setSession({ ...session, errors: session.errors + 1 });
    return false;
  }

  const input = useMoveInput({ fen: shownFen, enabled: userTurn, onMove: play });

  const expected = session && userTurn ? steps[session.ply] : null;
  let squareStyles: Record<string, CSSProperties> = {};
  if (session) {
    const last = shownIndex > 0 ? lastMoveFromFen(shownFen, steps[shownIndex - 1]?.uci) : null;
    squareStyles = mergeSquareStyles(lastMoveSquareStyles(last), checkSquareStyles(shownFen));
    if (expected && session.hint >= 1) squareStyles = mergeSquareStyles(squareStyles, moveHintSquareStyles(expected.from));
    squareStyles = mergeSquareStyles(squareStyles, interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets));
  } else {
    squareStyles = interactionSquareStyles(annotatedSquares, null, []);
  }

  const matedKing = useMemo(() => matedKingSquare(shownFen), [shownFen]);
  const mateReaction = useMateReaction(Boolean(matedKing), shownFen, session?.trap.side ?? "w");
  const orientation = session?.trap.side === "b" ? "black" : "white";

  const board = (
    <>
    <AccessibleChessboard
      options={{
        ...BASE_BOARD_OPTIONS, id: "trap",
        pieces,
        position: shownFen,
        boardOrientation: orientation,
        allowDragging: userTurn,
        canDragPiece: canDragSideToMove(shownFen),
        showAnimations: boardIsMeasurable("trap"),
        squareStyles,
        onPieceDrag: ({ square }) => { clearAnnotations(); if (square) input.showLegalMoves(square); },
        onPieceDragCancel: input.clearSelection,
        onPieceDrop: withPieceReturn(({ sourceSquare, targetSquare }) => userTurn && targetSquare !== null && input.handleDrop(sourceSquare, targetSquare)),
        onSquareClick: ({ square }) => { clearAnnotations(); if (userTurn) input.handleSquareClick(square); },
        onSquareRightClick: ({ square }) => { input.clearSelection(); toggleSquareAnnotation(square); },
      }}
    />
    {matedKing && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
    </>
  );

  if (drilling) return <MyTraining stage={stage} scope={drilling} backLabel={L("Pièges", "Traps")} onBack={onBack} onExit={() => { setDrilling(false); setProgress(loadTrapProgress()); }} />;

  if (session) {
    const { trap, view } = session;
    // The faulty move of the usual line; if the opponent varied right at that spot, we say so so that the refutation (written against that move) stays understandable.
    const mistakeSan = trap.moves[trap.mistakePly];
    const playedSan = steps[trap.mistakePly].san;
    // Not when the faulty move was played at another turn (same moves in another order).
    const faultReplaced = !session.line.some((san, ply) => ply % 2 === trap.mistakePly % 2 && san === mistakeSan);
    const faultText = session.varied && faultReplaced
      ? L(`Normalement l’adversaire joue ${mistakeSan}?, mais ici il a varié (${playedSan}) et le piège marchait quand même.`, `Normally your opponent plays ${mistakeSan}?, but here they varied (${playedSan}) and the trap still worked.`)
      : `${session.varied ? L(`L’adversaire a varié (${session.varied}), mais le piège marchait quand même. `, `Your opponent varied (${session.varied}), but the trap still worked. `) : ""}${L(`Le coup fautif de l’adversaire était ${mistakeSan}?.`, `Your opponent’s faulty move was ${mistakeSan}?.`)}`;
    const total = session.line.length;
    // Discovery: the usual line, the other replies that do not save the opponent, and the parades (replies that avoid the trap).
    const lineChoices = [
      { key: "main", label: L("Ligne principale", "Main line"), line: trap.moves, at: trap.mistakePly, note: null as string | null },
      ...(trap.variants ?? []).map((variant) => ({ key: `v${variant.ply}${variant.reply}`, label: numberedMove(variant.ply, variant.reply), line: variantLine(trap, variant), at: variant.ply, note: null as string | null })),
      ...(trap.parades ?? []).map((parade) => ({ key: `p${parade.reply}`, label: `✓ ${numberedMove(trap.mistakePly, parade.reply)}`, line: paradeLine(trap, parade), at: trap.mistakePly, note: paradeNote(trap, parade.reply) })),
    ];
    const chosen = lineChoices.find((choice) => choice.line.join(" ") === session.line.join(" ")) ?? lineChoices[0];
    const chooseLine = (key: string) => {
      const next = lineChoices.find((choice) => choice.key === key);
      if (!next || (!practicing && next.key === chosen.key)) return;
      playBoardSound("move");
      // From a practice run, the main line opens at its start; any other line at the reply that makes it.
      const fromStart = practicing && next.key === "main";
      setSession({ ...session, mode: "learn", line: next.line, varied: null, view: fromStart ? 0 : next.at + 1, switched: !fromStart });
      setMessage(null);
    };
    // A parade choice has its own note; the others open with their lead and end on the trap's parade.
    const lead = chosen.key === "main"
      ? trapText(trap).idea
      : L(`Autre réponse de l’adversaire (${chosen.label}) : le piège marche quand même.`, `Another reply from your opponent (${chosen.label}): the trap still works.`);
    const discoveryText = chosen.note ?? `${lead} ${L("Parade : ", "Defence: ")}${trapText(trap).defence}`;
    // The parade is said once, when the trap opens: it stays written, but is not repeated from line to line.
    const discoverySpeech = chosen.note ?? (session.switched ? lead : discoveryText);
    // The chips under the board say what the screen does: practise (on arrival), or walk through one of the lines.
    const chooseMode = (key: string) => {
      if (key !== "practice") chooseLine(key);
      else if (!practicing) begin(trap, "practice");
    };
    const practiseLabel = L("S’entraîner", "Practise");
    // One step along the line; reread at every render, so up to date when a held press repeats it continuously (as in the Review).
    stepRef.current = (delta) => {
      const next = Math.min(total, Math.max(0, view + delta));
      if (next === view) return;
      playBoardSound(delta > 0 ? soundKindForMove(steps[view].san) : "move");
      setSession((current) => (current ? { ...current, view: Math.min(total, Math.max(0, current.view + delta)) } : current));
    };
    return (
      <div className="theme-exercises calc-session trap-session trap-lines">
        <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
        <SessionHeading title={trapText(trap).name} subtitle={goalLabel(trap)} action={<ExploreButton fen={shownFen} orientation={orientation} past={fens.slice(0, shownIndex)} />} />

        <CutRow className="trap-chips">
          <ChoiceChips
            className="trap-line-chips"
            label={L("Entraînement, variantes et parades", "Practice, variations and defences")}
            value={practicing ? "practice" : chosen.key}
            onChange={chooseMode}
            options={[{ value: "practice", label: practiseLabel, content: <><Play size={14} aria-hidden="true" />{practiseLabel}</> }, ...lineChoices.map((choice) => ({ value: choice.key, label: frenchSan(choice.label) }))]}
          />
        </CutRow>

        {!practicing && (
          <>
            <CoachSays
              text={discoveryText}
              speech={discoverySpeech}
              white={trap.side === "w"}
              reaction={mateReaction}
            />
            {/* Same bar as in the Review: arrows on either side of the move strip. */}
            <MoveStripBar
              label={L("Coups du piège", "Trap moves")}
              items={lineStripItems(steps.map((step) => step.san), { view, onSelect: (next) => setSession({ ...session, view: next }) })}
              previous={{ disabled: view === 0, onStep: () => stepRef.current(-1), repeat: () => stepRef.current(-1) }}
              next={{ disabled: view === total, onStep: () => stepRef.current(1), repeat: () => stepRef.current(1) }}
            />
          </>
        )}

        {practicing && !finished && (
          <>
            <CoachSays
              white={trap.side === "w"}
              reaction={mateReaction}
              {...(session.hint >= 2 && expected
                ? { text: givenMove(shownFen, expected.san) }
                : message
                  ? { text: message, tone: "warning" as const, mood: "doubtful" as const }
                  : { text: L(`Joue les ${camp(trap.side)} de mémoire : l’adversaire répond seul et varie ses coups.`, `Play ${camp(trap.side)} from memory: your opponent replies on their own and varies.`) })}
            />
            {/* Desktop: the three blocks follow one another; phone: the counter and “Indice” share a line, the move bar goes below. */}
            <div className="trap-practice">
            <p className="calc-hint">{userTurn ? null : L("L’adversaire joue…", "Your opponent is playing…")}</p>
            <div className="trap-practice-bar">
              <MoveStripBar
                label={L("Coups joués", "Moves played")}
                items={lineStripItems(steps.slice(0, session.ply).map((step) => step.san), { view: session.ply, onSelect: () => {} })}
              />
            </div>
            <div className="calc-choices" ref={actionsRef}>
              <HintButton
                given={session.hint}
                total={2}
                solution={session.hint === 1}
                title={session.hint === 0 ? L("Indice : la pièce à jouer (I)", "Hint: the piece to move (I)") : session.hint === 1 ? L("Indice suivant : voir le coup (I)", "Next hint: show the move (I)") : undefined}
                disabled={!userTurn || session.hint >= 2}
                onClick={() => { setMessage(null); setSession({ ...session, hint: Math.min(2, session.hint + 1) as 1 | 2, errors: session.errors + 1 }); }}
              />
            </div>
            </div>
          </>
        )}

        {finished && (
          <>
            <CoachSays
              white={trap.side === "w"}
              reaction={mateReaction}
              tone={session.errors === 0 ? "success" : "neutral"}
              mood={session.errors === 0 ? "happy" : "neutral"}
              text={`${goalWon(trap)} ${session.errors === 0 ? L("Sans aucune erreur ni indice.", "No mistakes or hints.") : L(`${session.errors} erreur(s) ou indice(s) : rejoue-le pour le fixer.`, `${session.errors} mistake(s) or hint(s): play it again to fix it in your memory.`)} ${faultText} ${L("Parade : ", "Defence: ")}${trapText(trap).defence}`}
            />

            {/* Same blocks as the end of an exercise: moves played, then the buttons (primary first); the coach already says it is over. */}
            <div className="trap-practice">
            <div className="trap-practice-bar">
              <MoveStripBar
                label={L("Coups joués", "Moves played")}
                items={lineStripItems(steps.map((step) => step.san), { view: steps.length, onSelect: () => {} })}
              />
            </div>
            <div className="calc-choices">
              <button type="button" className="primary-button" onClick={() => begin(trap, "practice")}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Play again")}</button>
            </div>
            </div>
          </>
        )}
      </div>
    );
  }

  const learned = TRAPS.filter((trap) => trapKnown(trap, progress)).length;
  const played = TRAPS.filter((trap) => progress[trap.id]).length;
  // Hearted traps first: those worth a review, then the others, each group alphabetical; then the traps already played and to review; the rest is White's traps, then Black's, in the book's order.
  const favoriteRank = (trap: Trap) => listed.traps.includes(trap.id) ? (trapToReview(trap, progress) ? 0 : 1) : progress[trap.id] && trapToReview(trap, progress) ? 2 : 3;
  const byFavorite = (a: Trap, b: Trap) => favoriteRank(a) - favoriteRank(b) || (favoriteRank(a) < 2 ? trapText(a).name.localeCompare(trapText(b).name, undefined, { sensitivity: "base" }) : Number(a.side === "b") - Number(b.side === "b"));
  const query = search.trim();
  const shown = TRAPS.filter((trap) => searchMatches(trapText(trap).name, query) || searchMatches(trap.id, query)).sort(byFavorite);
  // Without a search, only the favourites and the reviews due are listed as such: the rest is folded by group, a trap outside the four groups keeping a row of its own.
  const inPlace = (trap: Trap) => Boolean(query) || favoriteRank(trap) < 3;
  const first = shown.filter(inPlace);
  const rest = shown.filter((trap) => !inPlace(trap));
  const groups = OPENING_GROUPS.map((group) => ({ ...group, traps: rest.filter((trap) => openingGroup(trap.moves) === group.id) })).filter(({ traps }) => traps.length > 0);
  const ungrouped = rest.filter((trap) => !openingGroup(trap.moves));

  const renderRow = (trap: Trap) => (
    <article key={trap.id} className="training-queue-item">
      <TrapThumb trap={trap} />
      <QueueRowOpen label={`${L("Jouer", "Play")} · ${trapText(trap).name}`} disabled={busy} onClick={() => begin(trap, "practice")}>
        <strong>{trapText(trap).name}</strong>
        <span>{camp(trap.side)} · {goalLabel(trap)}{progress[trap.id] ? ` · ${trapKnown(trap, progress) ? L("appris", "learned") : L("à revoir", "to review")}` : ""}</span>
      </QueueRowOpen>
      <div className="training-queue-actions">
        <FavoriteButton on={favorites.traps.includes(trap.id)} name={trapText(trap).name} onToggle={() => setFavorites(toggleTrapFavorite(trap.id))} />
      </div>
    </article>
  );

  return (
    <div className="theme-exercises">
      <GameThumbSprite />
      <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
      {/* Phone: the cards first, what the workshop is and its list under them. */}
      {!query && actions}
      <WorkshopHeading title={L("Pièges d’ouverture", "Opening traps")} started={Object.keys(progress).length > 0}
        intro={L("Des lignes courtes où l’adversaire perd gros s’il se trompe. Apprends à les jouer, et à les éviter.", "Short lines where one wrong move costs your opponent dearly. Learn to play them, and to avoid them.")}>
        <MasteryHeading kind="traps" learned={learned} total={TRAPS.length} due={played - learned}
          label={L(`${learned} piège(s) appris sur ${TRAPS.length}`, `${learned} of ${TRAPS.length} traps learned`)} />
      </WorkshopHeading>
      <SearchField sticky className="opening-search" value={search} onChange={setSearch} label={L("Chercher un piège", "Search a trap")} placeholder={L("Chercher un piège…", "Search a trap…")} clearLabel={L("Effacer la recherche", "Clear the search")} />
      {!query && <FavoritesNote favorites={favorites} kind="traps" />}
      <div className="training-queue">
        {first.map(renderRow)}
        {/* Same groups, same header and same body as the openings. */}
        {groups.map(({ id, label, idea, traps }) => {
          const count = traps.filter((trap) => trapKnown(trap, progress)).length;
          return (
            <FoldedGroup key={id} picture={<span className="theme-picture" aria-hidden="true"><CentrePicture group={id} /></span>} label={label()} idea={idea()}
              progress={L(`${count} appris sur ${traps.length}`, `${count} of ${traps.length} learned`)} rounds={DRILL_ROUNDS}
              expanded={openGroups.has(id)} busy={busy} onToggle={() => toggleGroup(id)} onStart={() => setDrilling(`traps:${id}`)}>
              {traps.map(renderRow)}
            </FoldedGroup>
          );
        })}
        {ungrouped.map(renderRow)}
        {query && !shown.length && <p className="training-footnote">{L("Aucun piège de ce nom.", "No trap with that name.")}</p>}
      </div>

    </div>
  );
}
