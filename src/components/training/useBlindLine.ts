import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { useMoveInput } from "../../hooks/useMoveInput";
import { markArrowGestureTaught } from "../../lib/arrowGesture";
import { blindVerdict, type BlindPly } from "../../lib/blindLine";
import { L } from "../../lib/hints/core";
import type { LineStep } from "../../lib/hints/line";
import { recordThreatAnswer } from "../../lib/threatReading";

/**
 * Blind calculation: once the right move is found, Galahad asks for the continuation without moving the pieces — his best reply, then your next
 * move, played on the frozen board (an arrow stays each time). He then says where the calculation departs from the line.
 */
export function useBlindLine({ steps, ready, lead, message, setMessage, arrowsKnown = false, mobile = false }: {
  /** Commented line of the solution: your move, its reply, your next move. */
  steps: LineStep[] | null | undefined;
  /** The right move was just found, no other question or line reading in progress. */
  ready: boolean;
  /** Galahad's answer to the previous question (« Exactement. »), kept above. */
  lead: string | null;
  message: string;
  setMessage: (message: string) => void;
  /** A previous bubble has already said that each move is drawn as an arrow. */
  arrowsKnown?: boolean;
  /** Touch screen: long press on the piece then drag; otherwise held right click. */
  mobile?: boolean;
}) {
  const line = useMemo(() => (steps && steps.length >= 3 && steps[0].own && !steps[1].own && steps[2].own ? steps : null), [steps]);
  const [played, setPlayed] = useState<BlindPly[]>([]);
  const [result, setResult] = useState<{ text: string; correct: boolean } | null>(null);
  const asking = line !== null && result === null && ready;
  // The gesture is said only once in the app: this instruction counts as said.
  useEffect(() => { if (asking) markArrowGestureTaught(); }, [asking]);
  // Calculated position: the one after your move, then after each half-move played blind.
  const fen = useMemo(() => {
    if (!line) return "";
    const chess = new Chess(line[0].fen);
    for (const ply of played) chess.move({ from: ply.uci.slice(0, 2), to: ply.uci.slice(2, 4), promotion: ply.uci[4] });
    return chess.fen();
  }, [line, played]);

  function finish(list: BlindPly[] = played) {
    if (!line) return;
    const verdict = blindVerdict([line[1], line[2]], list);
    recordThreatAnswer("visualize", verdict.correct);
    // The success message (and the motif) stays: the verdict is added below.
    const text = [lead, message, verdict.text].filter(Boolean).join("\n");
    setResult({ ...verdict, text });
    setMessage(text);
  }

  const input = useMoveInput({
    fen,
    enabled: asking,
    onMove: (from, to, promotion) => {
      let san = "";
      try { san = new Chess(fen).move({ from, to, promotion }).san; } catch { return false; }
      const next = [...played, { uci: `${from}${to}${promotion ?? ""}`, san }];
      setPlayed(next);
      if (next.length === 2) finish(next);
      // The board stays frozen: only the arrow remains.
      return false;
    },
  });

  // English notation: Galahad's bubble translates it.
  const shown = played.map((ply) => ply.san);
  // The gesture depends on the device; the previous step already said it to whoever saw it: then we do not repeat it.
  const gesture = mobile
    ? L("reste appuyé sur la pièce, glisse jusqu’à la case visée, relâche", "press and hold the piece, slide to the target square, release")
    : L("clic droit maintenu sur la pièce, glisse jusqu’à la case visée, relâche", "hold the right mouse button on the piece, drag to the target square, release");
  const ask = [
    lead,
    arrowsKnown
      ? L("Et la suite ? Trace sa meilleure réponse en flèche, puis ton coup suivant.", "And then? Draw their best reply as an arrow, then your next move.")
      : L(`Et la suite ? Trace sa meilleure réponse en flèche, puis ton coup suivant : ${gesture}.`, `And then? Draw their best reply as an arrow, then your next move: ${gesture}.`),
  ].filter(Boolean).join("\n");
  // Separate from the instruction: the bubble is not rewritten (nor reread) at every calculated move.
  const status = shown.length ? L(`Calculé : ${shown.join(", ")}.`, `Worked out: ${shown.join(", ")}.`) : null;
  // Arrows: your calculation (blue), then the real line (in red) when it departs from it, as long as Galahad talks about it.
  const arrows = asking
    ? { played: played.map((ply) => ply.uci), line: [] }
    : result && line && message === result.text ? { played: played.map((ply) => ply.uci), line: result.correct ? [] : [line[1].uci, line[2].uci] } : null;

  return { asking, ask, status, input, giveUp: () => finish(), arrows, revealed: result && line ? [line[1].fen] : [] };
}
