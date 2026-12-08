import { useEffect, useMemo, useState } from "react";
import { arrowGestureTaught, markArrowGestureTaught } from "../../lib/arrowGesture";
import { Chess } from "chess.js";
import { useMoveInput } from "../../hooks/useMoveInput";
import { candidateExercise } from "../../lib/candidateMoves";
import { L } from "../../lib/hints/core";
import { recordThreatAnswer } from "../../lib/threatReading";
import type { ReviewMove } from "../../lib/types";

/**
 * “Before playing, show your checks and captures”: once per exercise, the player plays each of their forced moves on the board
 * (the piece goes back, an arrow stays), then “Valider” (never triggered on its own: otherwise the end would reveal the number of moves). Galahad says which ones were missing; the answer counts as a habit.
 */
export function useCandidateMoves({ move, fen, message, ready, setMessage, touch = false, cued = false, tipTaught = false, skip = false }: {
  move: ReviewMove;
  fen: string;
  message: string;
  /** No other question or move in progress: the starting position, before the first move. */
  ready: boolean;
  setMessage: (message: string) => void;
  /** Touch screen: long press on the piece then drag; otherwise held right click. */
  touch?: boolean;
  /** The step cue (“2 Draw arrows”) is displayed above the buttons: the bubble no longer explains the gesture. */
  cued?: boolean;
  /** An animated tip already shows the gesture: the bubble does not describe it. */
  tipTaught?: boolean;
  /** Another question already covers this exercise: the arrows are not asked. */
  skip?: boolean;
}) {
  const all = useMemo(() => (skip ? null : candidateExercise(move)), [move, skip]);
  const [found, setFound] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  // “Valider” stays greyed out as long as no move is drawn (even a wrong one: otherwise, whoever sees nothing would be stuck).
  const [traced, setTraced] = useState(false);
  const [result, setResult] = useState<{ text: string; missed: string[]; dismissed: boolean } | null>(null);
  const asking = all !== null && result === null && ready;
  // The gesture is explained only at the very first arrow exercise (remembered); read at each new exercise, never along the way.
  const taught = useMemo(arrowGestureTaught, [move]) || tipTaught;
  useEffect(() => { if (asking) markArrowGestureTaught(); }, [asking]);
  // The instruction (“each move is drawn as an arrow”) has already been read: the following bubbles do not repeat it.
  const [introduced, setIntroduced] = useState(false);
  if (asking && !introduced) setIntroduced(true);

  // The side to move reminds that the pieces now move for real.
  const turn = move.color === "w" ? "Trait aux Blancs." : "Trait aux Noirs.";
  const turnEn = move.color === "w" ? "White to move." : "Black to move.";
  function finish(list: string[] = found) {
    if (!all) return;
    const missed = all.filter((candidate) => !list.includes(candidate.uci));
    const names = missed.map((candidate) => candidate.san).join(", ");
    const text = missed.length === 0
      ? L(`Tu les as tous vus. ${turn} À toi de jouer.`, `You saw them all. ${turnEn} Your move.`)
      : L(`Il t’en manquait ${missed.length} : ${names}. ${turn} À toi de jouer.`, `You missed ${missed.length}: ${names}. ${turnEn} Your move.`);
    recordThreatAnswer("candidates", missed.length === 0);
    setResult({ text, missed: missed.map((candidate) => candidate.uci), dismissed: false });
    setMessage(text);
  }

  const input = useMoveInput({
    fen,
    enabled: asking,
    onMove: (from, to) => {
      const uci = `${from}${to}`;
      setTraced(true);
      if (!all?.some((candidate) => candidate.uci === uci)) {
        let san = uci;
        try { san = new Chess(fen).move({ from, to, promotion: "q" }).san; } catch { /* move already checked as legal */ }
        setNote(L(`${san} n’est ni un échec ni une prise.`, `${san} is neither a check nor a capture.`));
        return false;
      }
      if (found.includes(uci)) { setNote(L("Celui-là est déjà montré.", "That one is already shown.")); return false; }
      const next = [...found, uci];
      setFound(next);
      setNote(null);
      // The piece goes back to its square: only the arrow stays.
      return false;
    },
  });

  // English notation: Galahad's bubble translates it.
  const sans = found.map((uci) => all?.find((candidate) => candidate.uci === uci)?.san ?? uci);
  // The answer to the previous question (“Que veut l’adversaire ?”) stays above the instruction.
  // After a question, a new step is announced: otherwise “Valider” seems to close the question just answered.
  // The “À toi de jouer” of the previous answer is removed: the instruction that follows already says what to do.
  const previous = message.replace(/\s*(À toi de jouer\.|Your move\.)\s*$/, "");
  // The gesture depends on the device: held right click with a mouse, long press on the piece then drag with a finger.
  const gesture = touch
    ? L("reste appuyé sur la pièce, glisse jusqu’à la case visée, relâche", "press and hold the piece, slide to the target square, release")
    : L("clic droit maintenu sur la pièce, glisse jusqu’à la case visée, relâche", "hold the right mouse button on the piece, drag to the target square, release");
  // With the step cue above the buttons (“2 Draw arrows (right click)”), the bubble does not repeat the gesture.
  const askText = [
    previous,
    message ? L("Étape suivante : tes échecs et tes prises.", "Next step: your checks and captures.") : "",
    message
      ? cued ? "" : taught ? L("Trace-les en flèches. Puis valide.", "Draw them as arrows. Then confirm.") : L(`Trace-les en flèches : ${gesture}. Puis valide.`, `Draw them as arrows: ${gesture}. Then confirm.`)
      : cued ? L("Quels sont tes échecs et tes prises ?", "What are your checks and captures?") : taught ? L("Trace tes échecs et tes prises en flèches. Puis valide.", "Draw your checks and captures as arrows. Then confirm.") : L(`Trace tes échecs et tes prises en flèches : ${gesture}. Puis valide.`, `Draw your checks and captures as arrows: ${gesture}. Then confirm.`),
  ].filter(Boolean).join("\n");
  // Only the arrow just drawn is announced (the earlier ones stay on the board): repeating the whole list at each arrow sounds odd.
  const lastSan = sans[sans.length - 1];
  const status = [lastSan ? L(`Vu : ${lastSan}.`, `Shown: ${lastSan}.`) : "", note ?? ""].filter(Boolean).join("\n") || null;
  // From the first arrow drawn, the bubble only says what Galahad thinks of it (the instruction has been read), instead of keeping the old text above it.
  const ask = traced && status ? status : askText;
  // Arrows: those shown during the question, then those that were missing as long as Galahad talks about them.
  // All seen: board cleaned. Some forgotten: they stay in red, with the arrows found, until the first press on the board (click or start of a drag) or the first move played.
  const arrows = asking ? { found, missed: [] } : result && !result.dismissed && result.missed.length > 0 && message === result.text ? { found, missed: result.missed } : null;
  // No effect during the question (the drawn arrows stay) or when nothing is displayed.
  const dismissArrows = () => setResult((current) => (current && !current.dismissed ? { ...current, dismissed: true } : current));

  return { available: all !== null, asking, answered: result !== null, ask, input, finish: () => finish(), canFinish: traced, traced, count: found.length, arrows, dismissArrows, introduced: introduced || taught, status: ask === status ? null : status };
}
