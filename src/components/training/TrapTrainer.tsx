import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { DrillStage } from "./DrillStage";
import { Compass, Eye, Play, RotateCcw } from "lucide-react";
import QueueRowOpen from "./QueueRowOpen";
import { Chessboard } from "react-chessboard";
import InspectorTabs from "../InspectorTabs";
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
import { trapToReview } from "../../lib/drill";
import { TRAPS, linePositions, lineSteps, loadTrapProgress, numberedMove, paradeLine, recordTrapResult, userMoveCount, userParity, variantLine, type Trap, type TrapVariant } from "../../lib/traps";
import { frenchSan } from "../../lib/reviewFormat";
import { START_FEN } from "../../lib/fenEditor";
import { withPieceReturn } from "../../lib/pieceReturn";
import ChoiceChips from "../ChoiceChips";
import SearchField from "../SearchField";
import FavoriteButton from "./FavoriteButton";
import { useSettledFavorites } from "../../hooks/useSettledFavorites";
import MyTraining, { DrillEntry, type Scope } from "./MyTraining";
import { loadFavorites, toggleTrapFavorite } from "../../lib/favorites";

type Mode = "learn" | "practice";
/** `line`: the line in progress (the trap's, or its variation once the opponent has varied); `varied`: the variation reply played, if any; `switched`: another line was chosen in discovery; `planned`: the variation drawn for this practice run (null: the main line). */
type Session = { trap: Trap; mode: Mode; line: string[]; varied: string | null; ply: number; errors: number; hint: 0 | 1 | 2; view: number; recorded: boolean; switched?: boolean; planned: TrapVariant | null };

/** Delay before Black's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
const goalLabel = (trap: Trap) => (trap.goal === "mat" ? L(`Mat en ${userMoveCount(trap)} coups`, `Mate in ${userMoveCount(trap)} moves`) : trap.goal === "dame" ? L("Gain de la dame", "Win the queen") : L("Gain d’une pièce", "Win a piece"));
const goalWon = (trap: Trap) => (trap.goal === "mat" ? L("Échec et mat !", "Checkmate!") : trap.goal === "dame" ? L("Dame gagnée !", "Queen won!") : L("Pièce gagnée !", "Piece won!"));
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const camp = (side: "w" | "b") => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));

/** Opening traps: we discover the line, then replay White's moves from memory (Black replies on its own). `stage`: location of the shared board. */

export default function TrapTrainer({ stage = null, busy = false, autoStart = false, onStarted, onBack, onOpenPosition, onRunChange }: { stage?: HTMLElement | null; busy?: boolean; /** The hub asks for a mixed series of traps to start straight away; `onStarted` says the request was taken. */ autoStart?: boolean; onStarted?: () => void; onBack?: (back: { label: string; go: () => void } | null) => void; onOpenPosition?: (fen: string, flipped: boolean) => void; onRunChange?: (running: boolean) => void }) {
  const settings = useSettings();
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const [progress, setProgress] = useState(loadTrapProgress);
  const [favorites, setFavorites] = useState(loadFavorites);
  const [listSide, setListSide] = useState<"w" | "b">("w");
  const [search, setSearch] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [drilling, setDrilling] = useState<false | Scope>(false);
  // The list keeps its order while stars are given or removed (see useSettledFavorites).
  const listed = useSettledFavorites(favorites, `${listSide}|${search}|${drilling ? 1 : 0}|${session ? 1 : 0}`);
  useEffect(() => {
    if (!autoStart) return;
    onStarted?.();
    setSession(null);
    setDrilling("traps");
  }, [autoStart, onStarted]);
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
    <Chessboard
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
      if (!next || next.key === chosen.key) return;
      playBoardSound("move");
      setSession({ ...session, line: next.line, varied: null, view: next.at + 1, switched: true });
    };
    // A parade choice has its own note; the others open with their lead and end on the trap's parade.
    const lead = chosen.key === "main"
      ? trapText(trap).idea
      : L(`Autre réponse de l’adversaire (${chosen.label}) : le piège marche quand même.`, `Another reply from your opponent (${chosen.label}): the trap still works.`);
    const discoveryText = chosen.note ?? `${lead} ${L("Parade : ", "Defence: ")}${trapText(trap).defence}`;
    // The parade is said once, when the trap opens: it stays written, but is not repeated from line to line.
    const discoverySpeech = chosen.note ?? (session.switched ? lead : discoveryText);
    // Free exploration: the displayed position opens in the Position view (any move, Stockfish lines, editing).
    const exploreButton = onOpenPosition && (
      <button type="button" className="tertiary-button" title={L("Ouvrir cette position dans l’onglet Position : jouer d’autres coups, voir les lignes de Stockfish", "Open this position in the Position tab: play other moves, see Stockfish lines")} onClick={() => onOpenPosition(shownFen, trap.side === "b")}><Compass size={16} aria-hidden="true" />{L("Explorer", "Explore")}</button>
    );
    // One step along the line; reread at every render, so up to date when a held press repeats it continuously (as in the Review).
    stepRef.current = (delta) => {
      const next = Math.min(total, Math.max(0, view + delta));
      if (next === view) return;
      playBoardSound(delta > 0 ? soundKindForMove(steps[view].san) : "move");
      setSession((current) => (current ? { ...current, view: Math.min(total, Math.max(0, current.view + delta)) } : current));
    };
    return (
      <div className="theme-exercises calc-session trap-session">
        <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
        <div className="training-card-heading trap-heading">
          <div>
            <h3>{trapText(trap).name}</h3>
            <p>{goalLabel(trap)} · {L("tu joues les ", "you play ")}{camp(trap.side)} · {practicing ? L("entraînement", "practice") : L("découverte", "discovery")}</p>
          </div>
        </div>

        {!practicing && (
          <>
            <CoachSays
              text={discoveryText}
              speech={discoverySpeech}
              white={trap.side === "w"}
              reaction={mateReaction}
            />
            {lineChoices.length > 1 && (
              <ChoiceChips
                className="trap-line-chips"
                label={L("Variantes et parades", "Variations and defences")}
                value={chosen.key}
                onChange={chooseLine}
                options={lineChoices.map((choice) => ({ value: choice.key, label: frenchSan(choice.label) }))}
              />
            )}
            {/* Same bar as in the Review: arrows on either side of the move strip. */}
            <MoveStripBar
              label={L("Coups du piège", "Trap moves")}
              items={lineStripItems(steps.map((step) => step.san), { view, onSelect: (next) => setSession({ ...session, view: next }) })}
              previous={{ disabled: view === 0, onStep: () => stepRef.current(-1), repeat: () => stepRef.current(-1) }}
              next={{ disabled: view === total, onStep: () => stepRef.current(1), repeat: () => stepRef.current(1) }}
            />
            <div className="calc-choices">
              <button type="button" className="primary-button" onClick={() => begin(trap, "practice")}><Play size={16} aria-hidden="true" />{L("S’entraîner", "Practise")}</button>
              {exploreButton}
            </div>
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
                  : { text: L(`Joue les coups des ${camp(trap.side)} de mémoire : l’adversaire répond seul, et il ne joue pas toujours la même chose.`, `Play ${camp(trap.side)}’s moves from memory: your opponent replies on their own, and does not always play the same thing.`) })}
            />
            {/* Desktop: the three blocks follow one another; phone: the counter and “Indice” share a line, the move bar goes below. */}
            <div className="trap-practice">
            <p className="calc-hint">{userTurn ? L(`Coup ${Math.floor(session.ply / 2) + 1} sur ${userMoveCount(trap, session.line)}`, `Move ${Math.floor(session.ply / 2) + 1} of ${userMoveCount(trap, session.line)}`) : L("L’adversaire joue…", "Your opponent is playing…")}</p>
            <div className="trap-practice-bar">
              <MoveStripBar
                label={L("Coups joués", "Moves played")}
                items={lineStripItems(steps.slice(0, session.ply).map((step) => step.san), { view: session.ply, onSelect: () => {} })}
              />
            </div>
            <div className="calc-choices" ref={actionsRef}>
              {/* The lines stay one tap away; the back bar already leads to the trap list. */}
              <button type="button" className="tertiary-button" title={L("Revoir la ligne", "Review the line")} onClick={() => begin(trap, "learn")}><Eye size={16} aria-hidden="true" />{L("Revoir", "Review")}</button>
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
              <button type="button" className="tertiary-button" title={L("Revoir la ligne", "Review the line")} onClick={() => begin(trap, "learn")}><Eye size={16} aria-hidden="true" />{L("Revoir", "Review")}</button>
              {exploreButton}
            </div>
            </div>
          </>
        )}
      </div>
    );
  }

  const learned = TRAPS.filter((trap) => progress[trap.id]?.clean).length;
  // Hearted traps first: those worth a review, then the others, each group alphabetical; the rest keeps the book's order.
  const favoriteRank = (trap: Trap) => listed.traps.includes(trap.id) ? (trapToReview(trap, progress) ? 0 : 1) : 2;
  const byFavorite = (a: Trap, b: Trap) => favoriteRank(a) - favoriteRank(b) || (favoriteRank(a) < 2 ? trapText(a).name.localeCompare(trapText(b).name, undefined, { sensitivity: "base" }) : 0);
  // A search looks through both sides (the side tabs are hidden meanwhile): the name or the first moves.
  const query = plain(search.trim());
  const shown = (query ? TRAPS.filter((trap) => plain(trapText(trap).name).includes(query) || plain(trap.id).includes(query)) : TRAPS.filter((trap) => trap.side === listSide)).sort(byFavorite);
  return (
    <div className="theme-exercises">
      <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
      <div className="training-card-heading"><div>
        <h3>{L("Pièges d’ouverture", "Opening traps")}</h3>
        <p>{L("Des lignes courtes où l’adversaire se fait mater (ou perd sa dame) s’il se trompe. Apprends à les jouer, et à les éviter.", "Short lines where your opponent gets mated (or loses their queen) if they go wrong. Learn to play them, and to avoid them.")}</p>
      </div></div>
      <div className="training-progress-metrics">
        <article><span>{L("Pièges", "Traps")}</span><strong>{TRAPS.length}</strong></article>
        <article><span>{L("Sus sans faute", "Known without error")}</span><strong>{learned}</strong></article>
      </div>
      <SearchField className="opening-search" value={search} onChange={setSearch} label={L("Chercher un piège", "Search a trap")} placeholder={L("Chercher un piège…", "Search a trap…")} clearLabel={L("Effacer la recherche", "Clear the search")} />
      {!query && <DrillEntry favorites={favorites} kind="traps" busy={busy} onStart={setDrilling} />}
      {!query && <InspectorTabs
        label={L("Camp des pièges", "Side of the traps")}
        value={listSide}
        onChange={setListSide}
        tabs={(["w", "b"] as const).map((side) => ({ id: side, label: `${camp(side)} · ${TRAPS.filter((trap) => trap.side === side).length}` }))}
      />}
      <div className="training-queue">
        {/* The favourites come first, those worth a review before the others, each group alphabetical. */}
        {shown.map((trap) => {
          const entry = progress[trap.id];
          return (
            <article key={trap.id} className="training-queue-item">
              <QueueRowOpen label={`${L("Jouer", "Play")} · ${trapText(trap).name}`} disabled={busy} onClick={() => begin(trap, "learn")}>
                <strong>{trapText(trap).name}</strong>
                <span>1.{trap.moves[0]} · {goalLabel(trap)}{entry ? ` · ${entry.clean} ${L("sans faute", "flawless")} / ${entry.played}` : ""}</span>
              </QueueRowOpen>
              <div className="training-queue-actions">
                <FavoriteButton on={favorites.traps.includes(trap.id)} name={trapText(trap).name} onToggle={() => setFavorites(toggleTrapFavorite(trap.id))} />
              </div>
            </article>
          );
        })}
        {query && !shown.length && <p className="training-footnote">{L("Aucun piège de ce nom.", "No trap with that name.")}</p>}
      </div>

    </div>
  );
}
