import { useEffect, useRef } from "react";
import { Minus } from "lucide-react";
import { pressShortcut } from "../../lib/keyboard";
import { ANSWER_KEYS, type OpponentChoice } from "../../lib/hints";
import KeyCap from "../KeyCap";
import { L } from "../../lib/hints/core";
import { avoidOverlaps, BestMovesArrows, spreadOffsets } from "../review/BoardOverlays";

// Neither red nor green: the colour links an answer to its arrow, it does not say whether the answer is right.
// Four colours: « Trouve la réfutation » offers four moves (A–D), each with its arrow.
export const ARROW_COLORS = ["var(--arrow-choice, #4aa8ff)", "#f5a524", "#e0709f", "var(--arrow-choice-d, #5f8fd0)"];

/**
 * An answer's arrow in miniature, as seen on the board (same direction, same elbow for a knight).
 * A long arrow keeps only its direction: the glyph always has the same size.
 */
export function ArrowGlyph({ uci, orientation, color, size: baseSize = 16 }: { uci: string; orientation: "white" | "black"; color: string; size?: number }) {
  const sign = orientation === "white" ? 1 : -1;
  // Screen: x to the right, y downwards.
  const dx = (uci.charCodeAt(2) - uci.charCodeAt(0)) * sign;
  const dy = (uci.charCodeAt(1) - uci.charCodeAt(3)) * sign;
  const knight = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1);
  // Knight: an L (2 + 1 squares) needs more room than a straight arrow: its long bar is worth twice the short one (elbow → tip included).
  // Long vertical bar: the button's height is counted, it is limited; horizontally, the width leaves room.
  const size = baseSize * (knight ? (Math.abs(dy) > Math.abs(dx) ? 1.1 : 1.45) : 1.25);
  const scale = knight ? size * 0.5 : size * 0.95 / (Math.hypot(dx, dy) || 1);
  const target = { x: dx * scale, y: dy * scale };
  const corner = knight ? (Math.abs(dx) > Math.abs(dy) ? { x: target.x, y: 0 } : { x: 0, y: target.y }) : null;
  const last = corner ?? { x: 0, y: 0 };
  const length = Math.hypot(target.x - last.x, target.y - last.y) || 1;
  const ux = (target.x - last.x) / length;
  const uy = (target.y - last.y) / length;
  // Identical stroke and tip for all the arrows: only the length changes.
  const head = baseSize * 0.3;
  const stem = { x: target.x - ux * head, y: target.y - uy * head };
  const half = head * 0.75;
  const wings = [{ x: stem.x - uy * half, y: stem.y + ux * half }, { x: stem.x + uy * half, y: stem.y - ux * half }];
  // Centred in the square: the middle of the bounding box, tip wings included.
  const points = [{ x: 0, y: 0 }, ...(corner ? [corner] : []), target, ...wings];
  const cx = (Math.min(...points.map((point) => point.x)) + Math.max(...points.map((point) => point.x))) / 2;
  const cy = (Math.min(...points.map((point) => point.y)) + Math.max(...points.map((point) => point.y))) / 2;
  const at = (point: { x: number; y: number }) => `${(point.x - cx + size / 2).toFixed(2)},${(point.y - cy + size / 2).toFixed(2)}`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false" overflow="visible">
      <polyline points={[{ x: 0, y: 0 }, ...(corner ? [corner] : []), stem].map(at).join(" ")} fill="none" stroke={color} strokeWidth={baseSize * 0.16} strokeLinejoin="round" />
      <polygon points={[target, ...wings].map(at).join(" ")} fill={color} />
    </svg>
  );
}

/** One arrow per answer, in the colour of its button; `only` keeps just one, that of the answer given. */
export function OpponentArrows({ choices, only, orientation, highlighted = null }: { choices: OpponentChoice[]; only?: OpponentChoice; orientation: "white" | "black"; /** Index of the hovered answer: the other arrows fade. */ highlighted?: number | null }) {
  const length = (uci: string) => Math.hypot(uci.charCodeAt(2) - uci.charCodeAt(0), uci.charCodeAt(3) - uci.charCodeAt(1));
  // The longest first: a short arrow placed on the same line (same starting square) stays visible above.
  // An answer played outside the list keeps its arrow. No letter on the board: the colour links the arrow to its button.
  const list = only && !choices.includes(only) ? [...choices, only] : choices;
  const shown = list
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => choice.uci && (!only || only === choice))
    .sort((a, b) => length(b.choice.uci!) - length(a.choice.uci!));
  // Each arrow has its colour hence its layer: the gap between aligned arrows (same start, same direction) is computed here, for all of them together.
  const offsets = spreadOffsets(shown.map(({ choice, index }) => ({ uci: choice.uci!, rank: index })));
  // Different pieces along the same line (a queen's arrow and the last leg of a knight's L): the knight takes its other route, straight arrows move apart.
  const avoid = avoidOverlaps(shown.map(({ choice }) => choice.uci!), offsets);
  return <>{shown.map(({ choice, index }) => <BestMovesArrows key={choice.uci} orientation={orientation} highlightedRank={highlighted === null || highlighted === index ? null : -1} color={ARROW_COLORS[index]} arrows={[{ uci: choice.uci!, rank: 1, offset: offsets.get(choice.uci!) ?? avoid.offsets.get(choice.uci!) ?? 0, bend: avoid.bend.has(choice.uci!) }]} />)}</>;
}

/** Answers to « Que veut l'adversaire ? »: letters, because digits require Shift on an AZERTY keyboard. */
export default function OpponentChoices({ choices, arrows, label, onAnswer, orientation = "white" }: { choices: OpponentChoice[]; arrows: boolean; label?: string; onAnswer: (choice: OpponentChoice) => void; orientation?: "white" | "black" }) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => pressShortcut(event, listRef.current);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="coach-choices" ref={listRef} role="group" aria-label={label ?? L("Que veut l’adversaire ?", "What does your opponent want?")}>
      {choices.map((choice, index) => (
        <button key={choice.text} type="button" className="secondary-button" aria-keyshortcuts={ANSWER_KEYS[index]} onClick={() => onAnswer(choice)}>
          <span className="coach-choice-label">{arrows && (choice.uci ? <ArrowGlyph uci={choice.uci} orientation={orientation} color={ARROW_COLORS[index]} size={15} /> : <Minus size={15} strokeWidth={3} />)}{choice.text}</span>
          <KeyCap>{ANSWER_KEYS[index]}</KeyCap>
        </button>
      ))}
    </div>
  );
}
