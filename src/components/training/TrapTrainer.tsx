import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CornerUpLeft, Eye, Play, RotateCcw } from "lucide-react";
import { Chessboard } from "react-chessboard";
import InspectorTabs from "../InspectorTabs";
import { MoveStripBar, lineStripItems } from "../MoveStrip";
import CoachSays from "./CoachSays";
import HintButton from "./HintButton";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { useSettings } from "../../hooks/useSettings";
import { useBoardSound } from "../../hooks/useBoardSound";
import { useIdleStage } from "../../hooks/useIdleStage";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { BASE_BOARD_OPTIONS, boardIsMeasurable } from "../../lib/boardTheme";
import { soundKindForMove } from "../../lib/boardSound";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { VerdictBadge } from "../review/BoardOverlays";
import { useReferenceEval } from "../PositionCoach";
import { whitePovScore } from "../../lib/reviewFormat";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../../lib/lastMove";
import { isTypingTarget } from "../../lib/keyboard";
import { L } from "../../lib/hints/core";
import { trapText } from "../../lib/trapsEn";
import { TRAPS, linePositions, lineSteps, loadTrapProgress, recordTrapResult, userMoveCount, userParity, variantLine, type Trap } from "../../lib/traps";

type Mode = "learn" | "practice";
/** `line`: the line in progress (the trap's, or its variation once the opponent has varied); `varied`: the variation reply played, if any. */
type Session = { trap: Trap; mode: Mode; line: string[]; varied: string | null; ply: number; errors: number; hint: 0 | 1 | 2; view: number; recorded: boolean };

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
/** Delay before Black's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
/** Chance that the opponent varies when a variation exists at his move: rare enough that the line stays the one being learned. */
const VARIANT_CHANCE = 0.35;
const hintStyle = (square: string): Record<string, CSSProperties> => ({ [square]: { boxShadow: "inset 0 0 0 5px #f59e0b", backgroundColor: "rgba(245,158,11,.4)" } });
const goalLabel = (trap: Trap) => (trap.goal === "mat" ? L(`Mat en ${userMoveCount(trap)} coups`, `Mate in ${userMoveCount(trap)} moves`) : trap.goal === "dame" ? L("Gain de la dame", "Win the queen") : L("Gain d’une pièce", "Win a piece"));
const goalWon = (trap: Trap) => (trap.goal === "mat" ? L("Échec et mat !", "Checkmate!") : trap.goal === "dame" ? L("Dame gagnée !", "Queen won!") : L("Pièce gagnée !", "Piece won!"));
const camp = (side: "w" | "b") => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));

/** Opening traps: we discover the line, then replay White's moves from memory (Black replies on its own). `stage`: location of the shared board. */
export type TrapEval = { score: number | undefined; computing: boolean };
/** Evaluation bar depth: opening positions are judged quickly, and the evaluation cache is shared with the Review. */
const EVAL_DEPTH = 12;

export default function TrapTrainer({ stage = null, busy = false, onBack, onEval }: { stage?: HTMLElement | null; busy?: boolean; onBack?: (back: { label: string; go: () => void } | null) => void; onEval?: (evaluation: TrapEval | null) => void }) {
  const settings = useSettings();
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const [progress, setProgress] = useState(loadTrapProgress);
  const [listSide, setListSide] = useState<"w" | "b">("w");
  const [session, setSession] = useState<Session | null>(null);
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

  // Automatic reply from the opponent: sometimes a variation that does not save him, only once per game.
  useEffect(() => {
    if (!session || session.mode !== "practice" || session.ply % 2 === userParity(session.trap) || session.ply >= session.line.length) return;
    const timer = window.setTimeout(() => {
      const options = session.varied ? [] : (session.trap.variants ?? []).filter((variant) => variant.ply === session.ply);
      const chosen = options.length && Math.random() < VARIANT_CHANCE ? options[Math.floor(Math.random() * options.length)] : null;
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

  useIdleStage(stage, !session);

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

  // Discovery: ← / → browse the line like the « ‹ › » buttons.
  useEffect(() => {
    if (!session || session.mode !== "learn") return;
    const total = session.trap.moves.length;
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
    setSession({ trap, mode, line: trap.moves, varied: null, ply: 0, errors: 0, hint: 0, view: 0, recorded: false });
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
    if (expected && session.hint >= 1) squareStyles = mergeSquareStyles(squareStyles, hintStyle(expected.from));
    squareStyles = mergeSquareStyles(squareStyles, interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets));
  } else {
    squareStyles = interactionSquareStyles(annotatedSquares, null, []);
  }

  const matedKing = useMemo(() => matedKingSquare(shownFen), [shownFen]);
  const orientation = session?.trap.side === "b" ? "black" : "white";

  // Evaluation bar: Stockfish judges the displayed position (score from White's point of view); a mate on the board fills the bar without calculation.
  const reference = useReferenceEval(session && !matedKing ? shownFen : null, EVAL_DEPTH);
  const mateScore = matedKing ? whitePovScore(-100000, shownFen) : undefined;
  const freshScore = mateScore ?? (reference ? whitePovScore(reference.scoreCp, shownFen) : undefined);
  const lastScore = useRef<number | undefined>(undefined);
  if (!session) lastScore.current = undefined;
  else if (freshScore !== undefined) lastScore.current = freshScore;
  const evalScore = session ? (freshScore ?? lastScore.current) : undefined;
  const evalComputing = Boolean(session) && freshScore === undefined;
  useEffect(() => {
    onEval?.(session ? { score: evalScore, computing: evalComputing } : null);
  }, [Boolean(session), evalScore, evalComputing, onEval]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onEval?.(null), [onEval]);

  const board = (
    <>
    <Chessboard
      options={{
        ...BASE_BOARD_OPTIONS,
        pieces,
        position: shownFen,
        boardOrientation: orientation,
        allowDragging: userTurn,
        showAnimations: boardIsMeasurable(),
        squareStyles,
        onPieceDrag: ({ square }) => { clearAnnotations(); if (square) input.showLegalMoves(square); },
        onPieceDragCancel: input.clearSelection,
        onPieceDrop: ({ sourceSquare, targetSquare }) => userTurn && targetSquare !== null && input.handleDrop(sourceSquare, targetSquare),
        onSquareClick: ({ square }) => { clearAnnotations(); if (userTurn) input.handleSquareClick(square); },
        onSquareRightClick: ({ square }) => { input.clearSelection(); toggleSquareAnnotation(square); },
      }}
    />
    {matedKing && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
    </>
  );

  if (session) {
    const { trap, view } = session;
    // The faulty move of the usual line; if the opponent varied right at that spot, we say so so that the refutation (written against that move) stays understandable.
    const mistakeSan = trap.moves[trap.mistakePly];
    const playedSan = steps[trap.mistakePly].san;
    const faultText = session.varied && playedSan !== mistakeSan
      ? L(`Normalement l’adversaire joue ${mistakeSan}? ; ici il a varié (${playedSan}), mais le piège marchait quand même.`, `Normally your opponent plays ${mistakeSan}?; here they varied (${playedSan}), but the trap still worked.`)
      : `${session.varied ? L(`L’adversaire a varié (${session.varied}), mais le piège marchait quand même. `, `Your opponent varied (${session.varied}), but the trap still worked. `) : ""}${L(`Le coup fautif de l’adversaire était ${mistakeSan}?.`, `Your opponent’s faulty move was ${mistakeSan}?.`)}`;
    const total = trap.moves.length;
    // One step along the line; reread at every render, so up to date when a held press repeats it continuously (as in the Review).
    stepRef.current = (delta) => {
      const next = Math.min(total, Math.max(0, view + delta));
      if (next === view) return;
      playBoardSound(delta > 0 ? soundKindForMove(steps[view].san) : "move");
      setSession((current) => (current ? { ...current, view: Math.min(total, Math.max(0, current.view + delta)) } : current));
    };
    return (
      <div className="theme-exercises calc-session trap-session">
        {stage && createPortal(board, stage)}
        <div className="training-card-heading trap-heading">
          <div>
            <h3>{trapText(trap).name}</h3>
            <p>{goalLabel(trap)} · {L("tu joues les ", "you play ")}{camp(trap.side)} · {practicing ? L("entraînement", "practice") : L("découverte", "discovery")}</p>
          </div>
        </div>

        {!practicing && (
          <>
            <CoachSays text={L(`${trapText(trap).idea} Parade : ${trapText(trap).defence}`, `${trapText(trap).idea} Defence: ${trapText(trap).defence}`)} white={trap.side === "w"} />
            {/* Same bar as in the Review: arrows on either side of the move strip. */}
            <MoveStripBar
              label={L("Coups du piège", "Trap moves")}
              items={lineStripItems(steps.map((step) => step.san), { view, onSelect: (next) => setSession({ ...session, view: next }) })}
              previous={{ disabled: view === 0, onStep: () => stepRef.current(-1), repeat: () => stepRef.current(-1) }}
              next={{ disabled: view === total, onStep: () => stepRef.current(1), repeat: () => stepRef.current(1) }}
            />
            <div className="calc-choices">
              <button type="button" className="secondary-button" title={L("Retour aux pièges", "Back to the traps")} onClick={() => setSession(null)}><CornerUpLeft size={16} aria-hidden="true" />{L("Retour", "Back")}</button>
              <button type="button" className="primary-button" onClick={() => begin(trap, "practice")}><Play size={16} aria-hidden="true" />{L("S’entraîner", "Practise")}</button>
            </div>
          </>
        )}

        {practicing && !finished && (
          <>
            <CoachSays
              white={trap.side === "w"}
              {...(message
                ? { text: message, tone: "warning" as const, mood: "doubtful" as const }
                : session.hint >= 2 && expected
                  ? { text: `${L("Le coup", "The move")}${L(" : ", ": ")}${expected.san}` }
                  : { text: L(`Joue les coups des ${camp(trap.side)} de mémoire : l’adversaire répond seul, et il ne joue pas toujours la même chose.`, `Play ${camp(trap.side)}’s moves from memory: your opponent replies on their own, and does not always play the same thing.`) })}
            />
            {/* Desktop: the three blocks follow one another; phone: the counter and « Indice » share a line, the move bar goes below. */}
            <div className="trap-practice">
            <p className="calc-hint">{userTurn ? L(`Coup ${Math.floor(session.ply / 2) + 1} sur ${userMoveCount(trap, session.line)}`, `Move ${Math.floor(session.ply / 2) + 1} of ${userMoveCount(trap, session.line)}`) : L("L’adversaire joue…", "Your opponent is playing…")}</p>
            <div className="trap-practice-bar">
              <MoveStripBar
                label={L("Coups joués", "Moves played")}
                items={lineStripItems(steps.slice(0, session.ply).map((step) => step.san), { view: session.ply, onSelect: () => {} })}
              />
            </div>
            <div className="calc-choices" ref={actionsRef}>
              <button type="button" className="secondary-button" title={L("Abandonner et revenir aux pièges", "Give up and go back to the traps")} onClick={() => setSession(null)}><CornerUpLeft size={16} aria-hidden="true" />{L("Annuler", "Cancel")}</button>
              <HintButton
                given={session.hint}
                total={2}
                solution={session.hint === 1}
                title={session.hint === 0 ? L("Indice : la pièce à jouer (I)", "Hint: the piece to move (I)") : session.hint === 1 ? L("Indice suivant : voir le coup (I)", "Next hint: show the move (I)") : undefined}
                disabled={!userTurn || session.hint >= 2}
                onClick={() => setSession({ ...session, hint: Math.min(2, session.hint + 1) as 1 | 2, errors: session.errors + 1 })}
              />
            </div>
            </div>
          </>
        )}

        {finished && (
          <>
            <CoachSays
              white={trap.side === "w"}
              tone={session.errors === 0 ? "success" : "neutral"}
              mood={session.errors === 0 ? "happy" : "neutral"}
              text={`${goalWon(trap)} ${session.errors === 0 ? L("Sans aucune erreur ni indice.", "No mistakes or hints.") : L(`${session.errors} erreur(s) ou indice(s) : rejoue-le pour le fixer.`, `${session.errors} mistake(s) or hint(s): play it again to fix it in your memory.`)} ${faultText} ${L("Parade : ", "Defence: ")}${trapText(trap).defence}`}
            />

            <div className="calc-choices">
              <button type="button" className="primary-button" onClick={() => begin(trap, "practice")}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Play again")}</button>
              <button type="button" className="secondary-button" title={L("Revoir la ligne", "Review the line")} onClick={() => begin(trap, "learn")}><Eye size={16} aria-hidden="true" />{L("Revoir", "Review")}</button>
            </div>
          </>
        )}
      </div>
    );
  }

  const learned = TRAPS.filter((trap) => progress[trap.id]?.clean).length;
  return (
    <div className="theme-exercises">
      {stage && createPortal(board, stage)}
      <div className="training-card-heading"><div>
        <h3>{L("Pièges d’ouverture", "Opening traps")}</h3>
        <p>{L("Des lignes courtes où l’adversaire se fait mater (ou perd sa dame) s’il se trompe. Apprends à les jouer, et à les éviter.", "Short lines where your opponent gets mated (or loses their queen) if they go wrong. Learn to play them, and to avoid them.")}</p>
      </div></div>
      <div className="training-progress-metrics">
        <article><span>{L("Pièges", "Traps")}</span><strong>{TRAPS.length}</strong></article>
        <article><span>{L("Sus sans faute", "Known without error")}</span><strong>{learned}</strong></article>
      </div>
      <InspectorTabs
        label={L("Camp des pièges", "Side of the traps")}
        value={listSide}
        onChange={setListSide}
        tabs={(["w", "b"] as const).map((side) => ({ id: side, label: `${camp(side)} · ${TRAPS.filter((trap) => trap.side === side).length}` }))}
      />
      <div className="training-queue">
        {TRAPS.filter((trap) => trap.side === listSide).map((trap) => {
          const entry = progress[trap.id];
          return (
            <article key={trap.id} className="training-queue-item">
              <div>
                <strong>{trapText(trap).name}</strong>
                <span>1.{trap.moves[0]} · {goalLabel(trap)}{entry ? ` · ${entry.clean} ${L("sans faute", "flawless")} / ${entry.played}` : ""}</span>
              </div>
              <button type="button" className="secondary-button" disabled={busy} onClick={() => begin(trap, entry ? "practice" : "learn")}><Play size={16} aria-hidden="true" />{L("Jouer", "Play")}</button>
            </article>
          );
        })}
      </div>

    </div>
  );
}
