import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { DrillStage } from "./DrillStage";
import { createPortal } from "react-dom";
import { SessionStrip, SessionStripSlot } from "./SessionStrip";
import { Chess } from "chess.js";
import { ArrowRight, RotateCcw } from "lucide-react";
import AccessibleChessboard from "../board/AccessibleChessboard";
import { MoveStripBar, lineStripItems } from "../MoveStrip";
import CoachSays from "./CoachSays";
import HintButton from "./HintButton";
import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { useSettings } from "../../hooks/useSettings";
import { useBoardSound } from "../../hooks/useBoardSound";
import { useIdleStage } from "../../hooks/useIdleStage";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, canDragSideToMove } from "../../lib/boardTheme";
import { soundKindForMove } from "../../lib/boardSound";
import { isTypingTarget } from "../../lib/keyboard";
import { useMateReaction } from "../../hooks/useMateReaction";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { VerdictBadge } from "../review/BoardOverlays";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles, moveHintSquareStyles } from "../../lib/lastMove";
import { withPieceReturn } from "../../lib/pieceReturn";
import { L } from "../../lib/hints/core";
import { givenMove } from "../../lib/hints/moveIdea";
import { loadFavorites, type Favorites } from "../../lib/favorites";
import { openingName } from "../../lib/openings";
import { FEATURED_FAMILIES, gambitNote, openingIdea } from "../../lib/openingIdeas";
import { buildFamilies, familiesInGroup, familyOf, familySide, loadOpeningLines, loadOpeningStudy, loadOpeningVary, nameAt, nodeAt, recordOpeningStudy, withCollections, type BookFamily, type OpeningGroup } from "../../lib/openingBook";
import { loadTrapProgress, recordTrapResult } from "../../lib/traps";
import { paradeNote, trapText } from "../../lib/trapsEn";
import { DRILL_ROUNDS, acceptedMoves, drawRound, drillItems, isSprung, opponentMove, retarget, roundOver, roundTree, trapDrillItems, varyRound, type DrillItem, type DrillRound } from "../../lib/drill";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";
import { recordPractice } from "./trainingSessions";

/** Delay before the opponent's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
const camp = (side: "w" | "b") => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));

/** `errors`: wrong moves and hints; `shown`: the move itself was given at least once. */
type Play = {
  items: DrillItem[]; round: DrillRound; number: number; sans: string[];
  errors: number; hints: number; shown: boolean; hint: 0 | 1 | 2; message: string | null; recorded: boolean;
};
type Result = { name: string; color: "w" | "b"; errors: number };

/** `mine`: the favourite openings and traps; `mine-openings`: the favourite openings only; `openings`: a mixed series of the main openings; `traps`: a mixed series of all the traps; a group: the main openings of that group, or its traps (`traps:`). */
export type Scope = "mine" | "mine-openings" | "openings" | "traps" | OpeningGroup | `traps:${OpeningGroup}`;
/** What a workshop starts as soon as it opens: a series, or the opening or trap of this id. */
export type AutoStart = Scope | { id: string };

/** The groups of openings, in the order of their cards. The word joiner (U+2060) keeps “semi-ouvertes” on one line. */
export const OPENING_GROUPS: readonly { id: OpeningGroup; label: () => string; moves: () => string; idea: () => string }[] = [
  { id: "open", label: () => L("Parties ouvertes", "Open Games"), moves: () => "1.e4 e5",
    idea: () => L("Les deux pions roi avancent de deux cases : les pièces sortent vite et les rois sont visés tôt.", "Both king's pawns advance two squares: the pieces come out fast and the kings are targeted early.") },
  { id: "semi-open", label: () => L("Parties semi-\u2060ouvertes", "Semi-\u2060Open Games"), moves: () => L("1.e4, autres réponses", "1.e4, other replies"),
    idea: () => L("Les Noirs répondent à 1.e4 autrement que par 1...e5 : les deux camps n'ont pas la même structure de pions.", "Black answers 1.e4 with something other than 1...e5: the two sides get different pawn structures.") },
  { id: "closed", label: () => L("Parties fermées", "Closed Games"), moves: () => "1.d4 d5",
    idea: () => L("Les deux pions dame se font face : le centre s’ouvre plus tard et la lutte tourne autour de d5.", "The queen's pawns face each other: the centre opens later and the fight is about d5.") },
  { id: "semi-closed", label: () => L("Parties semi-\u2060fermées", "Semi-\u2060Closed Games"), moves: () => L("1.d4, autres réponses", "1.d4, other replies"),
    idea: () => L("Les Noirs répondent à 1.d4 autrement que par 1...d5, souvent par 1...Cf6, pour contester le centre plus tard.", "Black answers 1.d4 with something other than 1...d5, often 1...Nf6, to challenge the centre later.") },
];
const ofTraps = (scope: Scope) => scope.startsWith("traps");
const groupOf = (scope: Scope) => OPENING_GROUPS.find(({ id }) => id === scope.replace("traps:", ""));

/** The openings and traps a series draws from: the favourites, or the main openings on the side they belong to. */
const scopedFavorites = (scope: Scope, families: readonly BookFamily[]): Favorites => {
  if (scope === "openings" || groupOf(scope)) return { openings: families.filter((family) => FEATURED_FAMILIES.includes(family.id)).map((family) => ({ color: familySide(family), family: family.id, variation: null })), traps: [] };
  const favorites = loadFavorites();
  return scope === "mine-openings" ? { ...favorites, traps: [] } : favorites;
};

/** Draws round `number` from the favourites as they stand now: what was just missed weighs more. */
function newRound(book: readonly BookFamily[], number: number, previousId: string | null, scope: Scope): Play | null {
  const group = groupOf(scope);
  const families = group ? familiesInGroup(book, group.id) : book;
  const items = ofTraps(scope) ? trapDrillItems(loadFavorites(), loadTrapProgress(), group?.id) : drillItems(scopedFavorites(scope, families), families, loadOpeningStudy(), loadTrapProgress(), Date.now());
  if (!items.length) return null;
  const drawn = drawRound(items, previousId);
  return { items, round: scope !== "openings" && !group && loadOpeningVary() ? varyRound(drawn, families) : drawn, number, sans: [], errors: 0, hints: 0, shown: false, hint: 0, message: null, recorded: false };
}

/** What the round was, told once it is over. */
const roundName = ({ round, sans }: Play) => (round.item.kind === "trap" ? trapText(round.item.trap).name : openingName(nameAt(roundTree(round), sans) ?? round.item.favorite.family));

/** Under the launch buttons of the Openings and Traps lists, as long as no star was given there: what a star is for. */
export function FavoritesNote({ favorites, kind }: { favorites: Favorites; kind: "openings" | "traps" }) {
  if (favorites[kind].length > 0) return null;
  return <p className="favorites-note">{kind === "openings"
    ? L("Touche l’étoile d’une ouverture pour composer ton entraînement.", "Tap the star of an opening to build your training.")
    : L("Touche l’étoile d’un piège pour composer ton entraînement.", "Tap the star of a trap to build your training.")}</p>;
}

/** “My favourites”: a series of positions from the favourite openings and traps, mixed. `stage`: location of the shared board. */
export default function MyTraining({ stage = null, backLabel, onExit, onBack, scope = "mine" }: {
  stage?: HTMLElement | null; backLabel: string; onExit: () => void; scope?: Scope;
  onBack?: (back: { label: string; go: () => void } | null) => void;
}) {
  const settings = useSettings();
  const stripSlot = useContext(SessionStripSlot);
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const [families, setFamilies] = useState<BookFamily[] | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [summary, setSummary] = useState(false);
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  const { playBoardSound } = useBoardSound(true, 1.0);

  useEffect(() => {
    let cancelled = false;
    void loadOpeningLines().then((lines) => withCollections(buildFamilies(lines))).catch(() => []).then((built) => {
      if (cancelled) return;
      setFamilies(built);
      setPlay(newRound(built, 1, null, scope));
    });
    return () => { cancelled = true; };
  }, []);

  const sans = play?.sans;
  const { fens, steps } = useMemo(() => {
    const chess = new Chess();
    const positions = [chess.fen()];
    const moves = (sans ?? []).map((san) => {
      const move = chess.move(san);
      positions.push(chess.fen());
      return { san: move.san, uci: move.from + move.to };
    });
    return { fens: positions, steps: moves };
  }, [sans]);
  const fen = fens[fens.length - 1];
  const color = play?.round.item.color ?? "w";
  const finished = Boolean(play && roundOver(play.round, play.sans));
  const userToMove = fen.split(" ")[1] === color;
  const userTurn = Boolean(play && !summary && !finished && userToMove);

  // Once the round is over, the moves can be browsed again (strip, ‹ ›, ← →) to understand what was played.
  const [browse, setBrowse] = useState<number | null>(null);
  const view = finished ? Math.min(browse ?? steps.length, steps.length) : steps.length;
  const shownFen = fens[view];
  useEffect(() => { setBrowse(null); }, [play?.round, play?.number]);
  const stepRef = useRef<(delta: number) => void>(() => {});
  // The defence drawn last round when the favourite is a collection (“Replies to 1.e4”, “Replies to 1.d4”): not drawn twice in a row.
  const lastDefense = useRef<string | null>(null);
  stepRef.current = (delta) => {
    const target = Math.min(steps.length, Math.max(0, view + delta));
    if (target === view) return;
    playBoardSound(delta > 0 ? soundKindForMove(steps[view].san) : "move");
    setBrowse(target);
  };
  useEffect(() => {
    if (!finished || summary) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      stepRef.current(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finished, summary]);

  // The opponent's reply.
  useEffect(() => {
    if (!play || summary || finished || userToMove) return;
    const length = play.sans.length;
    const timer = window.setTimeout(() => {
      const reply = opponentMove(play.round, play.sans, Math.random, lastDefense.current);
      if (reply && play.round.item.kind === "opening" && nodeAt(roundTree(play.round), play.sans)?.uniform) lastDefense.current = reply;
      if (!reply) return;
      playBoardSound(soundKindForMove(reply));
      setPlay((state) => (state && state.sans.length === length ? { ...state, sans: [...state.sans, reply], message: null } : state));
    }, REPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [play, summary, finished, userToMove, playBoardSound]);

  // End of a round: the result is kept only once. A parried trap counts only when something was missed.
  useEffect(() => {
    if (!play || !finished || play.recorded) return;
    const { item, parade } = play.round;
    // A round against another opening than the favourite does not count for it.
    if (item.kind === "opening" && !play.round.alt) recordOpeningStudy(item.id, { ok: play.errors === 0, hints: Math.min(2, play.hints) as 0 | 1 | 2, solutionShown: play.shown, seconds: null });
    else if (!parade || play.errors > 0) recordTrapResult(item.id, play.errors === 0);
    recordPractice(play.errors === 0);
    setResults((previous) => [...previous, { name: roundName(play), color: item.color, errors: play.errors }]);
    setPlay({ ...play, recorded: true, hint: 0, message: null });
  }, [play, finished]);

  useEffect(() => { clearAnnotations(); }, [fen, clearAnnotations]);
  useIdleStage(stage, summary);

  const leaveRef = useRef(onExit);
  leaveRef.current = onExit;
  const actionsRef = useRef<HTMLDivElement>(null);
  useActionShortcuts(actionsRef);
  useEffect(() => {
    onBack?.({ label: backLabel, go: () => leaveRef.current() });
    return () => onBack?.(null);
  }, [backLabel, onBack]);

  const accepted = useMemo(() => (play && userTurn ? acceptedMoves(play.items, play.round, play.sans) : []), [play?.items, play?.round, play?.sans, userTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  const expected = useMemo(() => {
    if (!accepted.length) return null;
    const move = new Chess(fen).move(accepted[0]);
    return { san: move.san, from: move.from, to: move.to };
  }, [accepted, fen]);

  function move(from: string, to: string): boolean {
    if (!play || !userTurn) return false;
    let san: string;
    try { san = new Chess(fen).move({ from, to, promotion: "q" }).san; } catch { return false; }
    if (accepted.includes(san)) {
      const next = [...play.sans, san];
      playBoardSound(soundKindForMove(san));
      setPlay({ ...play, round: retarget(play.items, play.round, next), sans: next, hint: 0, message: null });
      return true;
    }
    const group = groupOf(scope);
    if (group && play.sans.length < 2) {
      // The first moves make the group: another one is a different opening, not a mistake.
      const name = group.label().replace("\u2060", "");
      setPlay({ ...play, message: L(`Cette séance porte sur les ${name.toLowerCase()}. Essaie un autre coup.`, `This session is about the ${name}. Try another move.`) });
      return false;
    }
    const message = isSprung(play.round, play.sans)
      ? L("Il y a mieux ici. Cherche ce qui fait mal à l’adversaire, ou demande un indice.", "There is better here. Look for what hurts your opponent, or ask for a hint.")
      : scope === "openings" || ofTraps(scope) || group ? L("Ce coup sort de la théorie. Essaie encore, ou demande un indice.", "That move leaves the theory. Try again, or ask for a hint.")
      : L("Ce coup n’est pas dans ton répertoire. Essaie encore, ou demande un indice.", "That move is not in your repertoire. Try again, or ask for a hint.");
    setPlay({ ...play, errors: play.errors + 1, message });
    return false;
  }

  const input = useMoveInput({ fen, enabled: userTurn, onMove: move });

  const last = view > 0 ? lastMoveFromFen(shownFen, steps[view - 1].uci) : null;
  let squareStyles = mergeSquareStyles(lastMoveSquareStyles(last), checkSquareStyles(shownFen));
  if (play && expected && play.hint >= 1) squareStyles = mergeSquareStyles(squareStyles, moveHintSquareStyles(expected.from));
  if (play && expected && play.hint >= 2) squareStyles = mergeSquareStyles(squareStyles, moveHintSquareStyles(expected.to));
  squareStyles = mergeSquareStyles(squareStyles, interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets));

  const matedKing = useMemo(() => matedKingSquare(shownFen), [shownFen]);
  const mateReaction = useMateReaction(Boolean(matedKing), shownFen, color);
  const orientation = color === "b" ? "black" : "white";

  const board = (
    <>
      <AccessibleChessboard
        options={{
          ...BASE_BOARD_OPTIONS, id: "drill",
          pieces,
          position: shownFen,
          boardOrientation: orientation,
allowDragging: userTurn,
          canDragPiece: canDragSideToMove(shownFen),
          showAnimations: boardIsMeasurable("drill"),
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

  if (summary) {
    const clean = results.filter((result) => result.errors === 0).length;
    return (
      <div className="theme-exercises">
        <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
        <div className="training-card-heading"><div>
          <h3>{L("Série terminée", "Series over")}</h3>
          <p>{L(`${clean} sans faute sur ${results.length}.`, `${clean} flawless out of ${results.length}.`)}</p>
        </div></div>
        <div className="training-queue">
          {results.map((result, index) => (
            <article key={index} className="training-queue-item">
              <div>
                <strong>{result.name}</strong>
                <span>{camp(result.color)} · {result.errors === 0 ? L("sans faute", "flawless") : L(`${result.errors} erreur(s) ou indice(s)`, `${result.errors} mistake(s) or hint(s)`)}</span>
              </div>
            </article>
          ))}
        </div>
        <div className="calc-choices">
          <button type="button" className="primary-button" onClick={() => { if (!families) return; setResults([]); setSummary(false); setPlay(newRound(families, 1, null, scope)); }}><RotateCcw size={16} aria-hidden="true" />{L("Relancer", "Start again")}</button>
        </div>
      </div>
    );
  }

  if (!play) {
    return (
      <div className="theme-exercises">
        <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
        <p className="training-footnote" role="status">{families ? L("Aucun favori jouable.", "No playable favourite.") : L("Préparation de ta série…", "Preparing your series…")}</p>
      </div>
    );
  }

  // Nothing here may name the opening or the trap before the round is over.
  let coach: { text: string; tone?: "neutral" | "success" | "warning"; mood?: "neutral" | "happy" | "doubtful" };
  if (finished) {
    const { item, parade } = play.round;
    const outcome = play.errors === 0
      ? L("Sans aucune erreur ni indice.", "No mistakes or hints.")
      : L(`${play.errors} erreur(s) ou indice(s) : ${item.kind === "trap" ? "il" : "elle"} reviendra plus souvent.`, `${play.errors} mistake(s) or hint(s): it will come back more often.`);
    const name = roundName(play);
    const text = item.kind === "opening"
      ? `${L(`C’était : ${name}.`, `That was: ${name}.`)} ${outcome} ${openingIdea(play.round.alt ? familyOf(nameAt(roundTree(play.round), play.sans) ?? "") : item.favorite.family) ?? ""} ${gambitNote(fens[steps.length], color, steps[steps.length - 1]?.san, item.kind === "opening" ? nameAt(roundTree(play.round), play.sans) ?? item.favorite.family : "")}`
      : parade
        ? `${L(`C’était : ${name}, mais l’adversaire a paré avec ${parade.reply}.`, `That was: ${name}, but your opponent defended with ${parade.reply}.`)} ${outcome} ${paradeNote(item.trap, parade.reply)}`
        : `${L(`C’était : ${name}. Le coup fautif de l’adversaire : ${item.trap.moves[item.trap.mistakePly]}?.`, `That was: ${name}. Your opponent’s faulty move: ${item.trap.moves[item.trap.mistakePly]}?.`)} ${outcome}`;
    coach = { text: text.trim(), tone: play.errors === 0 ? "success" : "neutral", mood: play.errors === 0 ? "happy" : "neutral" };
  } else if (play.message) {
    coach = { text: play.message, tone: "warning", mood: "doubtful" };
  } else if (play.hint >= 2 && expected) {
    coach = { text: givenMove(fen, expected.san) };
  } else {
    coach = { text: L("Joue comme dans une vraie partie : je ne te dis pas ce que tu affrontes.", "Play as in a real game: I will not say what you are facing.") };
  }

  const lastRound = play.number >= DRILL_ROUNDS;
  const next = () => {
    if (lastRound || !families) { setSummary(true); return; }
    setPlay(newRound(families, play.number + 1, play.round.item.id, scope));
  };

  return (
    <div className="theme-exercises calc-session trap-session drill-session">
      <DrillStage stage={stage} board={board} fen={shownFen} orientation={orientation} />
      {stripSlot && createPortal(<SessionStrip wording={L("Exercice ", "Exercise ")} now={play.number} total={DRILL_ROUNDS} />, stripSlot)}
      <SessionHeading
        title={ofTraps(scope) ? L("Pièges", "Traps") : scope === "mine" ? L("Mes favoris", "My favourites") : L("Ouvertures", "Openings")}
        subtitle={scope === "mine-openings" ? L("Mes favoris", "My favourites") : groupOf(scope)?.label()}
        action={<ExploreButton fen={shownFen} orientation={orientation} past={fens.slice(0, view)} />}
      />
      <CoachSays white={color === "w"} text={coach.text} tone={coach.tone} mood={coach.mood} reaction={mateReaction} />
      <div className="trap-practice">
        <p className="calc-hint">{finished || userTurn ? null : L("L’adversaire joue…", "Your opponent is playing…")}</p>
        <div className="trap-practice-bar">
          <MoveStripBar
            label={L("Coups joués", "Moves played")}
            items={lineStripItems(steps.map((step) => step.san), { view, onSelect: (target) => { if (finished) setBrowse(target); } })}
            previous={finished ? { disabled: view === 0, onStep: () => stepRef.current(-1), repeat: () => stepRef.current(-1) } : undefined}
            next={finished ? { disabled: view === steps.length, onStep: () => stepRef.current(1), repeat: () => stepRef.current(1) } : undefined}
          />
        </div>
        <div className="calc-choices" ref={actionsRef}>
          {!finished && (
            <HintButton
              given={play.hint}
              total={2}
              solution={play.hint === 1}
              title={play.hint === 0 ? L("Indice : la pièce à jouer (I)", "Hint: the piece to move (I)") : play.hint === 1 ? L("Indice suivant : voir le coup (I)", "Next hint: show the move (I)") : undefined}
              disabled={!userTurn || play.hint >= 2}
              onClick={() => setPlay({ ...play, hint: Math.min(2, play.hint + 1) as 1 | 2, hints: play.hints + 1, errors: play.errors + 1, shown: play.shown || play.hint === 1, message: null })}
            />
          )}
          {finished && <button type="button" className="primary-button" onClick={next}><ArrowRight size={16} aria-hidden="true" />{lastRound ? L("Voir le résumé", "See the summary") : L("Suivant", "Next")}</button>}
        </div>
      </div>
    </div>
  );
}
