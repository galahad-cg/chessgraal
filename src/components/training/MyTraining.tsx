import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { DrillStage } from "./DrillStage";
import OpponentVary from "./OpponentVary";
import { createPortal } from "react-dom";
import { SessionStrip, SessionStripSlot } from "./SessionStrip";
import { Chess } from "chess.js";
import { ArrowRight, Play, RotateCcw, Star } from "lucide-react";
import { Chessboard } from "react-chessboard";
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
import { openingName, withFrenchArticle } from "../../lib/openings";
import { gambitNote, openingIdea } from "../../lib/openingIdeas";
import { buildFamilies, familyOf, loadOpeningLines, loadOpeningStudy, loadOpeningVary, nameAt, nodeAt, recordOpeningStudy, withCollections, type BookFamily } from "../../lib/openingBook";
import { loadTrapProgress, recordTrapResult } from "../../lib/traps";
import { paradeNote, trapText } from "../../lib/trapsEn";
import { DRILL_ROUNDS, acceptedMoves, drawRound, drillItems, drillSummary, facedWithBlack, isSprung, opponentMove, retarget, roundOver, roundTree, trapDrillItems, varyRound, type DrillItem, type DrillRound } from "../../lib/drill";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";

/** Delay before the opponent's reply, to let the move just played be seen. */
const REPLY_DELAY_MS = 650;
const camp = (side: "w" | "b") => (side === "w" ? L("Blancs", "White") : L("Noirs", "Black"));

/** `errors`: wrong moves and hints; `shown`: the move itself was given at least once. */
type Play = {
  items: DrillItem[]; round: DrillRound; number: number; sans: string[];
  errors: number; hints: number; shown: boolean; hint: 0 | 1 | 2; message: string | null; recorded: boolean;
};
type Result = { name: string; color: "w" | "b"; errors: number };

/** `mine`: the favourite openings and traps; `mine-openings` / `mine-traps`: only the favourites of that kind; `traps`: a mixed series of all the traps. */
export type Scope = "mine" | "mine-openings" | "mine-traps" | "traps";

/** The favourites a series draws from. */
const scopedFavorites = (scope: Scope): Favorites => {
  const favorites = loadFavorites();
  return scope === "mine-openings" ? { ...favorites, traps: [] } : scope === "mine-traps" ? { ...favorites, openings: [] } : favorites;
};

/** Draws round `number` from the favourites as they stand now: what was just missed weighs more. */
function newRound(families: readonly BookFamily[], number: number, previousId: string | null, scope: Scope): Play | null {
  const items = scope === "traps" ? trapDrillItems(loadFavorites(), loadTrapProgress()) : drillItems(scopedFavorites(scope), families, loadOpeningStudy(), loadTrapProgress(), Date.now());
  if (!items.length) return null;
  const drawn = drawRound(items, previousId);
  return { items, round: loadOpeningVary() ? varyRound(drawn, families) : drawn, number, sans: [], errors: 0, hints: 0, shown: false, hint: 0, message: null, recorded: false };
}

/** What the round was, told once it is over. */
const roundName = ({ round, sans }: Play) => (round.item.kind === "trap" ? trapText(round.item.trap).name : openingName(nameAt(roundTree(round), sans) ?? round.item.favorite.family));

/** Entry to the series, at the top of the Openings and Traps lists: the first button plays the favourites of this tab, “My favourites” both kinds. */
export function DrillEntry({ favorites, kind, busy, onStart, vary = false, onVary }: { favorites: Favorites; kind: "openings" | "traps"; busy: boolean; onStart: (scope: Scope) => void; vary?: boolean; onVary?: (next: boolean) => void }) {
  const count = favorites.openings.length + favorites.traps.length;
  const own = favorites[kind].length;
  const ownScope: Scope = kind === "openings" ? "mine-openings" : "mine-traps";
  const [families, setFamilies] = useState<BookFamily[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadOpeningLines().then((lines) => { if (!cancelled) setFamilies(withCollections(buildFamilies(lines))); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  const items = useMemo(() => drillItems(own ? { ...favorites, [kind === "openings" ? "traps" : "openings"]: [] } : favorites, families, loadOpeningStudy(), loadTrapProgress(), Date.now()), [favorites, families, kind, own]);
  const summary = drillSummary(items);
  // Why Black can count more than the openings kept: those kept as White are also faced.
  const faced = facedWithBlack(items, favorites);
  if (!count) return <p className="training-footnote">{L("Touche l’étoile d’une ouverture ou d’un piège pour composer ton entraînement.", "Tap the star of an opening or a trap to build your training.")}</p>;
  return (
    <div className="training-queue">
      <article className="training-queue-item is-selected" style={{ flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px" }}>
          <strong>{L("Mes favoris", "My favourites")}</strong>
          <span>{[favorites.openings.length > 0 && L(`${favorites.openings.length} ouverture(s)`, `${favorites.openings.length} opening(s)`), favorites.traps.length > 0 && L(`${favorites.traps.length} piège(s)`, `${favorites.traps.length} trap(s)`)].filter(Boolean).join(" · ")}{L(` · série de ${DRILL_ROUNDS}, sans annoncer ce que tu affrontes`, ` · a series of ${DRILL_ROUNDS}, without saying what you are facing`)}</span>
          <span>{L(`Avec les Blancs : ${summary.white} · avec les Noirs : ${summary.black}`, `As White: ${summary.white} · as Black: ${summary.black}`)}</span>
          {faced.length > 0 && <span>{faced.length === 1
            ? L(`Tu joueras aussi contre ${withFrenchArticle(openingName(faced[0]))}, avec les Noirs.`, `You will also play against the ${openingName(faced[0])}, as Black.`)
            : L("Tu joueras aussi contre tes ouvertures blanches, avec les Noirs.", "You will also play against your White openings, as Black.")}</span>}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {/* On a phone the workshop hub is not on screen: the series stay reachable from the card (on a large display the hub launches them). */}
          {own > 0 && <button type="button" className="drill-mobile-only primary-button" disabled={busy} onClick={() => onStart(ownScope)}><Play size={16} aria-hidden="true" />{kind === "openings" ? L("Ouvertures", "Openings") : L("Pièges", "Traps")}</button>}
          <button type="button" className={`drill-mobile-only ${own > 0 ? "secondary-button" : "primary-button"}`} disabled={busy} onClick={() => onStart("mine")}><Star size={16} aria-hidden="true" />{L("Mes favoris", "My favourites")}</button>
        </div>
        {kind === "openings" && own > 0 && onVary && <OpponentVary value={vary} onChange={onVary} />}
        {!own && <p className="training-footnote drill-desktop-note" style={{ flex: "1 1 100%" }}>{kind === "openings" ? L("Aucune ouverture en favori : touche l’étoile d’une ouverture pour la retrouver ici. Tes pièges favoris se lancent depuis “Mes favoris”.", "No favourite opening yet: tap an opening’s star to find it here. Your favourite traps start from “My favourites”.") : L("Aucun piège en favori : touche l’étoile d’un piège pour le retrouver ici. Tes ouvertures favorites se lancent depuis “Mes favoris”.", "No favourite trap yet: tap a trap’s star to find it here. Your favourite openings start from “My favourites”.")}</p>}
      </article>
    </div>
  );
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
    const message = isSprung(play.round, play.sans)
      ? L("Il y a mieux ici. Cherche ce qui fait mal à l’adversaire, ou demande un indice.", "There is better here. Look for what hurts your opponent, or ask for a hint.")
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
      <Chessboard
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
      {stripSlot && createPortal(<SessionStrip wording={L("Manche ", "Round ")} now={play.number} total={DRILL_ROUNDS} />, stripSlot)}
      <SessionHeading
        title={scope === "mine-openings" ? L("Ouvertures", "Openings") : scope === "mine" ? L("Mes favoris", "My favourites") : L("Pièges", "Traps")}
        subtitle={scope === "mine-openings" || scope === "mine-traps" ? L("Mes favoris", "My favourites") : undefined}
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
