import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FRESH_MS, LifeReactionContext } from "../review/GalahadReactions";
import { MATE_CLAC_MS } from "../../lib/boardSound";
import { createPortal } from "react-dom";
import { Play, RotateCcw, X } from "lucide-react";
import { useSettings } from "../../hooks/useSettings";
import { glossarySegments, type GlossaryEntry } from "../../lib/glossary";
import { avatarHintSeen, markAvatarHintSeen } from "../../lib/coachHint";
import { frenchSan } from "../../lib/reviewFormat";
import type { CoachStyle } from "../../lib/reviewSettings";
import { isTypingTarget } from "../../lib/keyboard";
import { L } from "../../lib/hints/core";
import { BOARD_KNIGHT } from "../../lib/boardPieces";
import { plainCoachText } from "../../lib/coachText";
import { speak, speakAfter, stopSpeaking, voiceLevel, voiceNamesMove } from "../../lib/speech";

const ACTION_ICONS = {
  hint: <><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z" /></>,
  retry: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  solution: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  done: <path d="M20 6 9 17l-5-5" />,
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
  theme: <path d="M6 17l5-5-5-5M13 17l5-5-5-5" />,
  play: <path d="M7 4.5v15l12-7.5z" />,
};

/** Small action button icon (stroke, text colour). */
export function ActionIcon({ name }: { name: keyof typeof ACTION_ICONS }) {
  return (
    <svg className="action-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ACTION_ICONS[name]}
    </svg>
  );
}

/** A coach message, as displayed in the bubble then kept in the history. */
export type CoachTone = "neutral" | "success" | "warning" | "danger";
/** Bubble tone from the move's class: inaccuracy = warning, mistake or blunder = danger, other class = success. */
export function toneForVerdict(verdict: string | null | undefined): CoachTone {
  if (!verdict) return "neutral";
  if (verdict === "inaccuracy") return "warning";
  return verdict === "mistake" || verdict === "blunder" ? "danger" : "success";
}
export type CoachEntry = { key: string; tone: CoachTone; verdict?: string | null; text: string; note: string | null };

/** Avatar expression: neutral, delighted (success), annoyed (mistake), focused (analysis), attentive (hint). */
export type CoachMood = "neutral" | "happy" | "doubtful" | "angry" | "furious" | "thinking" | "hint" | "sleeping" | "knight";
/** Galahad's mood from the move's class (single source: Review, Position, Exercise): inaccuracy = sceptical, mistake = annoyed, blunder = furious, other class = delighted. Without a class, falls back on the tone. */
export function moodForVerdict(verdict: string | null | undefined, tone: CoachTone = toneForVerdict(verdict)): CoachMood {
  if (verdict === "blunder") return "furious";
  if (verdict === "mistake") return "angry";
  if (verdict === "inaccuracy") return "doubtful";
  return tone === "success" ? "happy" : tone === "danger" ? "furious" : tone === "warning" ? "angry" : "neutral";
}

/** A fault (inaccuracy, mistake or blunder): what happens from the player's point of view when it is the opponent who commits it. */
const FAULTS = new Set(["inaccuracy", "mistake", "blunder"]);
/**
 * Galahad's tone and mood for an opponent's move, from the tracked player's point of view: their fault is good news (delighted, success tone),
 * their good move is not worth celebrating (neutral). The player's move keeps the rules of `toneForVerdict` / `moodForVerdict`.
 */
export function opponentReaction(verdict: string | null | undefined): { tone: CoachTone; mood: CoachMood } {
  return verdict && FAULTS.has(verdict) ? { tone: "success", mood: "happy" } : { tone: "neutral", mood: "neutral" };
}

/**
 * Galahad's reaction when he does not comment on the opponent's moves (Review setting): he stays, without a word, on the tracked player's side,
 * but only a blunder of theirs makes him react (delighted): every other move leaves him neutral, so he does not react at every move.
 */
export function silentReaction(verdict: string | null | undefined): { tone: CoachTone; mood: CoachMood } {
  return verdict === "blunder" ? { tone: "success", mood: "happy" } : { tone: "neutral", mood: "neutral" };
}

/**
 * Crown of victory (mate delivered), invisible as long as the CSS does not show it. `placement` places it (base centre at point 0 0, points up);
 * the fall animation is on the outer group, which does not touch this placement.
 * So that it is threaded on and not stuck in front of the head: band curved forwards, points spread apart (the head shows between them) and, in `back`,
 * the rear points, drawn behind the knight.
 */
const CROWN_FRONT = ["M-6 -1.4L-6.4 -6.6-3.4 -3.2Z", "M-2 -1.4L0 -8 2 -1.4Z", "M6 -1.4L6.4 -6.6 3.4 -3.2Z", "M-6 -1.8Q0 .8 6 -1.8V-.2Q0 2.4 -6 -.2Z"];
const CROWN_BACK = ["M-4.6 -1.4L-4.2 -6.2-1.4 -2Z", "M4.6 -1.4L4.2 -6.2 1.4 -2Z"];
function CoachCrown({ placement, back = false }: { placement: string; back?: boolean }) {
  const glint = `coach-glint-${useId().replace(/:/g, "")}`;
  const shapes = back ? CROWN_BACK : CROWN_FRONT;
  return (
    <g className="coach-crown" aria-hidden="true"><g transform={placement} strokeLinejoin="round">
      {shapes.map((d) => <path key={"o" + d} d={d} style={{ fill: "var(--crown-out, #2b1b00)", stroke: "var(--crown-out, #2b1b00)" }} strokeWidth="1.6" />)}
      {shapes.map((d) => <path key={d} d={d} style={{ fill: back ? "var(--crown-back, #b98516)" : "var(--crown-fill, #f6cf62)", stroke: back ? "var(--crown-back-edge, #6b4a08)" : "var(--crown-edge, #c98f12)" }} strokeWidth=".6" />)}
      {!back && <>
        {/* Glint: a flash of light sweeps over the crown once it is placed. */}
        <clipPath id={glint}>{CROWN_FRONT.map((d) => <path key={d} d={d} />)}</clipPath>
        <g clipPath={`url(#${glint})`}><rect className="coach-glint" x="-1.4" y="-10" width="2.2" height="14" fill="#fff" stroke="none" transform="skewX(-22)" /></g>
        <path d="M-5.4 -.9Q0 1.5 5.4 -.9" stroke="#a86f00" strokeWidth=".5" />
        <circle cx="-3.6" cy="-.15" r=".8" fill="#e5484d" stroke="#7a1015" strokeWidth=".3" />
        <circle cx="0" cy=".3" r=".45" fill="#fff3b8" stroke="none" /><circle cx="3.6" cy="-.15" r=".45" fill="#fff3b8" stroke="none" />
      </>}
    </g></g>
  );
}

/** Coach avatar: Jarvis-style interface rings (cyan) around a single GLaDOS-style eye (orange iris). */
function CoachAvatar() {
  const eyeClip = `coach-eye-clip-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" focusable="false">
      <circle className="coach-ring" cx="16" cy="16" r="14" strokeDasharray="7 3.2 2 3.2" />
      <circle cx="16" cy="16" r="10.2" opacity=".55" />
      <path d="M16 1.5v3M16 27.5v3M1.5 16h3M27.5 16h3" strokeWidth="1.8" />
      <path d="M5.4 9.2A12 12 0 0 1 9.2 5.4M22.8 5.4a12 12 0 0 1 3.8 3.8M26.6 22.8a12 12 0 0 1-3.8 3.8M9.2 26.6a12 12 0 0 1-3.8-3.8" strokeWidth="1" opacity=".7" />
      <path d="M9.4 12.4A7.6 7.6 0 0 1 12.4 9.4M19.6 9.4a7.6 7.6 0 0 1 3 3M22.6 19.6a7.6 7.6 0 0 1-3 3M12.4 22.6a7.6 7.6 0 0 1-3-3" strokeWidth="1.1" opacity=".7" />
      <circle cx="4.6" cy="4.6" r=".6" fill="currentColor" stroke="none" opacity=".7" />
      <circle cx="27.4" cy="27.4" r=".6" fill="currentColor" stroke="none" opacity=".7" />
      <g className="coach-talk">
      <circle cx="16" cy="16" r="6.6" fill="#0b1114" strokeWidth="1.6" />
      <defs><clipPath id={eyeClip}><circle cx="16" cy="16" r="6.6" /></clipPath></defs>
      <RobotEye range={1.5} symmetric>
      <g className="coach-pupil" stroke="none">
        <circle className="coach-iris" cx="16" cy="16" r="4.4" />
        <circle className="coach-iris-core" cx="16" cy="16" r="2.7" />
        <rect className="coach-slit" x="15.1" y="12.6" width="1.8" height="6.8" rx=".9" />
        <circle cx="13.9" cy="13.8" r="1" fill="#fff" fillOpacity=".85" />
      </g>
      </RobotEye>
      <g clipPath={`url(#${eyeClip})`} stroke="none" fill="#0b1114">
        <rect className="coach-lid coach-lid-top" x="8" y="8" width="16" height="6.5" />
        <ellipse className="coach-lid coach-lid-bottom" cx="16" cy="22.5" rx="9" ry="4.6" />
      </g>
      </g>
      <CoachCrown placement="translate(16 9.9) scale(.9)" />
    </svg>
  );
}

/** Common silhouette of the « robot knight » variants: head in profile, nape and neck. */
const KNIGHT_PATH = "M7 29.5L7.3 26.9C7.4 26 8.4 25.4 9.5 25.2C10.5 22.5 12.2 21 13.6 19.6C12 19.8 10.2 20.8 8.4 20.4C6.4 20 5.2 18.4 5.6 16.8C6 15.2 8.2 13.6 10 11.2C11 9.6 11.6 8 12.2 6L13.8 3.8 15.4 5.9C18 5.2 21 6.2 23 9C26 13 26.6 19 24.4 25C25.4 25.2 25.8 25.8 25.8 26.9L26 29.5Z";
/** Common frame: clipped disc, animated silhouette (`coach-knight`); the eye carries `coach-knight-eye` and takes the mood colour. */
function RobotFrame({ children }: { children: (shapeClip: string) => ReactNode }) {
  // Identifiers specific to each avatar: with shared ids, `url(#…)` pointed to the <clipPath> of a hidden avatar (display: none), which clips nothing, and the knight's nape shadow spilled out as a grey rectangle as long as that avatar existed (on reload).
  const uid = useId().replace(/:/g, "");
  const disc = `coach-robot-disc-${uid}`;
  const shape = `coach-robot-shape-${uid}`;
  const plate = `coach-robot-plate-${uid}`;
  const bevel = `coach-robot-bevel-${uid}`;
  return (
    <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <defs>
        {/* Engraved board: light coming from the top left corner (light rim at the top left, dark at the bottom right). */}
        <radialGradient id={plate} cx=".5" cy=".35" r=".8"><stop offset="0" style={{ stopColor: "var(--av-plate-1, #3a4553)" }} /><stop offset="1" style={{ stopColor: "var(--av-plate-2, #0d1217)" }} /></radialGradient>
        <linearGradient id={bevel} x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" style={{ stopColor: "var(--av-bevel-hi-c, #fff)", stopOpacity: "var(--av-bevel-hi, .7)" }} /><stop offset=".5" style={{ stopColor: "var(--av-bevel-hi-c, #fff)", stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: "var(--av-bevel-lo-c, #000)", stopOpacity: "var(--av-bevel-lo, .7)" }} /></linearGradient>
        <clipPath id={disc}><circle cx="16" cy="16" r="13.3" /></clipPath>
        <clipPath id={shape}><path d={KNIGHT_PATH} /></clipPath>
      </defs>
      {/* The disc clips from outside `coach-flip`: it stays fixed during its fall (the knight is visible only inside the circle: jumping, it passes behind and disappears) instead of carrying its disc away and being cut off sharply by the SVG's frame. */}
      {/* The knight is reduced to fit inside the dotted ring (r = 14.4) instead of spilling over its frame. Raised one unit relative to the bounding box's centre (16.65): the wide base weighs at the bottom, the pointed head at the top, and the whole looked too low. */}
      {/* Rear points of the crown: behind the knight, so that he has his head inside. */}
      <g className="coach-flip"><g transform="translate(16 16) scale(.86) translate(-15.8 -17.8)"><g className="coach-talk"><g className="coach-knight"><CoachCrown back placement="translate(17 7.6) rotate(6) scale(.88)" /></g></g></g></g>
      {/* Engraved board: solid disc, raised rim, cream graduations (outlined in black to stay legible) that turn gently. */}
      <circle cx="16" cy="16" r="15.6" fill={`url(#${plate})`} stroke="none" />
      <circle cx="16" cy="16" r="15.2" stroke={`url(#${bevel})`} strokeWidth="1" pointerEvents="none" />
      <circle className="coach-ring" cx="16" cy="16" r="14" style={{ stroke: "var(--av-ring-out, #000)" }} strokeOpacity=".55" strokeWidth="1.4" strokeDasharray="5 2.4 1.5 2.4" pointerEvents="none" />
      <circle className="coach-ring" cx="16" cy="16" r="14" style={{ stroke: "var(--av-ring, #e6d8bd)" }} strokeWidth=".6" strokeDasharray="5 2.4 1.5 2.4" pointerEvents="none" />
      {/* The knight casts a sharp drop shadow on the board. */}
      <g clipPath={`url(#${disc})`}><g className="coach-flip"><g transform="translate(16 16) scale(.86) translate(-15.8 -17.8)"><g className="coach-talk"><g className="coach-knight">
        {/* Drop shadow: same shape as the knight, offset (black in a dark theme, light brown in a light theme). */}
        <path d={KNIGHT_PATH} stroke="none" style={{ fill: "var(--av-hard-fill, #000)", opacity: "var(--av-hard, .5)" }} transform="translate(2 2.4)" />
        {children(`url(#${shape})`)}
        {/* Best-move glint on the knight: a bright flash sweeps over the head (invisible outside that mood). */}
        <g clipPath={`url(#${shape})`} pointerEvents="none"><rect className="coach-knight-glint" x="-2" y="0" width="5" height="34" fill="#fff" stroke="none" transform="skewX(-22)" /></g>
        {/* Furious: small wisps of smoke come out of the muzzle (invisible outside that mood). */}
        <g className="coach-smoke" pointerEvents="none">{[0, 1, 2].map((i) => <circle key={i} cx="7.4" cy="17.6" r="1.1" />)}</g>
      </g></g></g></g></g>
      {/* The crown follows the head: same groups as the knight, but outside the disc that would clip its points. */}
      <g className="coach-flip"><g transform="translate(16 16) scale(.86) translate(-15.8 -17.8)"><g className="coach-talk"><g className="coach-knight"><CoachCrown placement="translate(17 7.6) rotate(6) scale(.88)" /></g></g></g></g>
    </svg>
  );
}

/** Robot knights' eye: looks away at random intervals (pivot simulated by a compression in width) and blinks at random intervals (sometimes twice in a row). */
function RobotEye({ children, range = 0.9, symmetric = false, roaming = true }: { children: ReactNode; range?: number; symmetric?: boolean; roaming?: boolean }) {
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!roaming || (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    let timer = 0;
    const look = () => {
      const x = Math.random() < 0.25 ? 0 : symmetric ? Math.random() * 2 - 1 : -Math.random();
      setGaze({ x, y: (Math.random() * 2 - 1) * 0.5 });
      timer = window.setTimeout(look, 1800 + Math.random() * 3200);
    };
    timer = window.setTimeout(look, 1200 + Math.random() * 2000);
    return () => window.clearTimeout(timer);
  }, []);
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: number[] = [];
    const close = (delay: number, then?: () => void) => {
      timers.push(window.setTimeout(() => {
        setBlink(true);
        timers.push(window.setTimeout(() => { setBlink(false); then?.(); }, 180));
      }, delay));
    };
    const schedule = () => close(2000 + Math.random() * 5500, () => {
      if (Math.random() < 0.25) close(240, schedule); else schedule();
    });
    schedule();
    return () => timers.forEach(window.clearTimeout);
  }, []);
  const style = { transform: `translate(${(gaze.x * range).toFixed(2)}px, ${(gaze.y * range).toFixed(2)}px) scale(${(1 - Math.abs(gaze.x) * 0.5).toFixed(2)}, 1)` };
  return <g className="coach-robot-look" style={style}><g className="coach-robot-blink" style={{ transform: `scale(1, ${blink ? 0.04 : 1})` }}>{children}</g></g>;
}

const KNIGHT_EYE = "M9.9 16.2L12.4 13.1 18 14 16.9 15.8 12.1 16.3Z";

/** « Cyber » robot knight: the board's knight in the player's colour, only the eye stays Galahad's. */
function CoachCyberAvatar({ white = false }: { white?: boolean }) {
  const { shape } = BOARD_KNIGHT;
  const side = white ? "w" : "b";
  const colors = BOARD_KNIGHT.colors[side];
  // Same --pc-* variables as the board pieces: the knight follows the colour theme, falling back on the original steel.
  const c = (name: keyof typeof colors) => `var(--pc-${side}-${name}, ${colors[name]})`;
  return (
    <RobotFrame>{() => (<>
      <path d={shape.body} style={{ stroke: "var(--pc-outline, #0a1018)", strokeWidth: "var(--pc-outline-w, 2.6)" }} />
      <path d={shape.body} style={{ fill: c("fill"), stroke: c("rim") }} strokeWidth="1.1" />
      <path d={shape.shade} style={{ stroke: c("shade"), strokeWidth: "var(--pc-shade-w, 2.4)" }} />
      <path d={shape.shine} style={{ stroke: c("shine"), strokeWidth: "var(--pc-shine-w, 1.8)" }} />
      <path d={shape.details} style={{ stroke: c("detail") }} strokeWidth=".8" />
      <RobotEye roaming={false}><path className="coach-knight-eye" d={KNIGHT_EYE} /></RobotEye>
      {/* Mate suffered: the eye turns into a cross (displayed by the CSS only in that state). */}
      <path className="coach-ko" d="M11.5 12.7L16.5 16.7M16.5 12.7L11.5 16.7" strokeWidth="1.6" />
      <path className="coach-mouth" d="M11.8 18.9L6.2 18.9 7.5 20.7Z" />
      {/* Mate delivered: the little smile (displayed by the CSS only in that state). */}
      <path className="coach-smile" d="M8.6 19.7Q10.8 20.7 12.5 18.9Q10.8 19.3 8.6 19.7Z" />
    </>)}</RobotFrame>
  );
}

export function CoachAvatarFor({ style, white = false }: { style: CoachStyle; white?: boolean }) {
  if (style === "cyber") return <CoachCyberAvatar white={white} />;
  return <CoachAvatar />;
}

/** Galahad's avatar alone (without a bubble), for the settings: follows the chosen style. */
export function CoachAvatarBadge({ style, size = 56, white = false }: { style: CoachStyle; size?: number; white?: boolean }) {
  return (
    <span className="coach-message coach-avatar-badge" data-style={style} style={{ "--coach-size": `${size}px`, animation: "none" } as CSSProperties} aria-hidden="true">
      <span className="coach-avatar" data-mood="neutral" data-style={style} data-white={white && style === "cyber" ? "" : undefined} data-robot={style !== "merlin" ? "" : undefined}>
        <CoachAvatarFor style={style} white={white} />
      </span>
    </span>
  );
}


/** False: the bubble's text appears at once (the voice, for its part, keeps reading it). True: it is written character by character. */
let textTyping = false;
/** Reserved for the tests of progressive writing. */
export const setTextTyping = (on: boolean) => { textTyping = on; };
const TYPING_TICK_MS = 32;
const TYPING_CHARS_PER_TICK = 1;

/** Writing duration of `length` characters, in milliseconds: what follows the text waits for this delay. */
export const typingDuration = (length: number) => Math.ceil(length / TYPING_CHARS_PER_TICK) * TYPING_TICK_MS;

/** Number of clicks on the bubble: each one finishes the text being written at once. */
const TypingSkips = createContext(0);
/** Each line being written signals it to the bubble (+1 at the start, −1 at the end): Galahad animates his mate only once his bubble has been read. */
const TypingReport = createContext<((delta: number) => void) | null>(null);
/** Mate or victory: the animation starts `ARM_GAP_MS` after the end of writing, and never before the « clack » of the mate sound (mate suffered: the animation starts there; mate delivered: the kick peaks there); at `ARM_MAX_MS` if the bubble is late. */
const ARM_GAP_MS = 150;
const ARM_MAX_MS = 10000;
/** Duration of the crown's fall until it touches the head (delay + 65% of `life-crown`, see 05-coach-galahad.css). */
const CROWN_LAND_MS = 700;
/** Delay between the start of the kick and its high point (16% of `coach-rear`, which starts at the same moment the crown lands): this high point is what falls on the « clack ». */
const REAR_PEAK_MS = 350;

/**
 * Notified when a chess term opens in a bubble line (`term`, `line`) and when it closes (`line` null):
 * the screen can then illustrate the term on the board (the Review's fork). Returning `true` says the drawing
 * is enough: the written definition is not displayed.
 */
export const TermOpenContext = createContext<((term: string, line: string | null) => boolean | void) | null>(null);

/** Texts that Galahad has already written and read (Review, Position): on returning to them (previous move, variation read again), the bubble is instant and silent. */
const readTexts = new Set<string>();
const RememberRead = createContext(false);
/** Forgets what Galahad has read (tests). */
export const forgetReadTexts = () => readTexts.clear();

/** True while the bubble waits for Galahad's first sound: the writing starts with his voice. */
const TypingHeld = createContext(false);

/** Beyond that, the bubble writes itself without waiting for the voice: a synthesis that is too slow must not leave it empty. */
const VOICE_WAIT_MS = 4000;
/** Trick: `NAP_TAPS` clicks on the avatar, each within `NAP_TAP_GAP_MS` of the previous, put him to sleep. */
const NAP_TAPS = 5;
const NAP_TAP_GAP_MS = 500;

/** For each segment: true if it is a term of the « Motif : Fourchette · Clouage. » list (the sentence that names the motif), not a term of the comment. */
function motifTerms(segments: ReturnType<typeof glossarySegments>): boolean[] {
  let before = "";
  return segments.map((segment) => {
    const isTerm = typeof segment !== "string";
    const flag = isTerm && /(?:Motif|Theme)[^.:]*:[^.]*$/.test(before);
    before += isTerm ? segment.text : segment;
    return flag;
  });
}

/** Number of lines a bubble shows at the outset: the rest waits behind « Voir plus » (one idea at a time, not a slab). */
export const BUBBLE_LINE_BUDGET = 3;

/** Index (exclusive) up to which to show text blocks without exceeding `BUBBLE_LINE_BUDGET` lines; the first block is always shown. */
export function foldPoint(blocks: string[]): number {
  let used = 0;
  for (let i = 0; i < blocks.length; i += 1) {
    used += blocks[i].split("\n").length;
    if (used >= BUBBLE_LINE_BUDGET) return i + 1;
  }
  return blocks.length;
}

/** « Voir plus » button: shows `children` (the rest of the bubble); closes again as soon as `id` (the bubble's content) changes. */
export function MoreLines({ id, children }: { id: string; children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (openId === id) return <>{children}</>;
  return <button type="button" className="coach-more" onClick={() => setOpenId(id)}>{L("Voir plus", "Show more")}</button>;
}

/** Writes the text character by character, after `delay` ms; the rest is made invisible so that the bubble keeps its final size. */
export function TypedText({ text: raw, className, delay = 0, after }: { text: string; className?: string; delay?: number; /** Placed after the text once written (badge next to the title). */ after?: ReactNode }) {
  const text = plainCoachText(frenchSan(raw));
  const [count, setCount] = useState(0);
  const [begun, setBegun] = useState<string | null>(null);
  const skips = useContext(TypingSkips);
  const remember = useContext(RememberRead);
  const seenSkips = useRef(skips);
  // A text already started is not erased if the voice restarts for a line added to the bubble.
  const waiting = useContext(TypingHeld) && begun !== text;
  // Before display: a new text must not appear a whole frame before being written.
  useLayoutEffect(() => {
    const skipped = seenSkips.current !== skips;
    seenSkips.current = skips;
    const instant = !textTyping || skipped || (remember && readTexts.has(text)) || (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (instant) { setBegun(text); setCount(text.length); return; }
    setCount(0);
    if (waiting) return;
    setBegun(text);
    let timer = 0;
    const start = window.setTimeout(() => {
      if (remember) readTexts.add(text);
      timer = window.setInterval(() => {
        setCount((current) => {
          const next = Math.min(text.length, current + TYPING_CHARS_PER_TICK);
          if (next >= text.length) window.clearInterval(timer);
          return next;
        });
      }, TYPING_TICK_MS);
    }, delay);
    return () => { window.clearTimeout(start); window.clearInterval(timer); };
  }, [text, delay, skips, waiting]);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  // New text (another move): the open term does not follow it, otherwise its illustration reopens on every move and freezes the board.
  useLayoutEffect(() => setOpenTerm(null), [text]);
  const segments = useMemo(() => glossarySegments(text), [text]);
  const motifFlags = useMemo(() => motifTerms(segments), [segments]);
  const written = count >= text.length;
  const reportWriting = useContext(TypingReport);
  useLayoutEffect(() => {
    if (written || !reportWriting) return;
    reportWriting(1);
    return () => reportWriting(-1);
  }, [written, reportWriting]);
  const onTermOpen = useContext(TermOpenContext);
  const onTermOpenRef = useRef(onTermOpen);
  onTermOpenRef.current = onTermOpen;
  const [illustrated, setIllustrated] = useState(false);
  useLayoutEffect(() => {
    if (!openTerm || !written) return;
    setIllustrated(onTermOpenRef.current?.(openTerm, text) === true);
    return () => { setIllustrated(false); onTermOpenRef.current?.(openTerm, null); };
  }, [openTerm, text, written]);
  // Once the text is written, its chess terms become buttons: a press shows the definition under the line.
  if (written && segments.some((segment) => typeof segment !== "string")) {
    const open = segments.find((segment) => typeof segment !== "string" && segment.entry.name === openTerm) as { entry: GlossaryEntry } | undefined;
    return (
      <>
        <p className={className}>
          {segments.map((segment, i) => typeof segment === "string" ? segment : (
            <button key={i} type="button" className={motifFlags[i] ? "gloss-term" : "gloss-term gloss-chip"} aria-expanded={openTerm === segment.entry.name} onClick={(event) => { event.stopPropagation(); setOpenTerm(openTerm === segment.entry.name ? null : segment.entry.name); }}>{segment.text}</button>
          ))}
          {after}
        </p>
        {open && !illustrated && <p className="coach-gloss" role="note"><strong>{open.entry.label}</strong>{L(" : ", ": ")}{open.entry.definition}
</p>}
      </>
    );
  }
  // During writing, the terms already have the size of their final badge: the text does not reflow when they become clickable.
  let offset = 0;
  const typing = segments.map((segment, i) => {
    const part = typeof segment === "string" ? segment : segment.text;
    const start = offset;
    offset += part.length;
    const shown = part.slice(0, Math.max(0, count - start));
    const rest = part.slice(shown.length);
    const content = <>{shown}<span className="coach-rest">{rest}</span></>;
    return typeof segment === "string" ? <Fragment key={i}>{content}</Fragment> : <span key={i} className={motifFlags[i] ? "gloss-term-pending" : "gloss-term-pending gloss-chip"}>{content}</span>;
  });
  return (
    <p className={className} aria-label={text}>
      <span aria-hidden="true">{typing}</span>
      {written && after}
    </p>
  );
}

/** Why Galahad stays silent while his voice is enabled; nothing when it is ready. */
/** Strongest tilt and lift, in degrees and in drawing units (32 on a side). */
const TALK_TILT = 3;
const TALK_LIFT = 0.7;
/** Speed at which the movement follows the voice, per second: it starts fast and falls back gently. */
const TALK_ATTACK = 18;
const TALK_RELEASE = 5;
/** Below it, Galahad stays silent: low enough that a comma does not restart his ring. */
const TALK_QUIET = 0.02;
/** When he names a move, he tilts his head towards the board, on his left, and keeps it there for the length of a pause between two pieces. */
const LOOK_BOW = -7;
const LOOK_SPEED = 9;
const LOOK_HOLD_MS = 400;
/** The mouth follows each syllable, the head only the momentum of the sentence. */
const MOUTH_ATTACK = 45;
const MOUTH_RELEASE = 16;
/** Closed mouth: a line, not a void. */
const MOUTH_SHUT = 0.14;

/** Avatar out of sight (swipe to the variations, scrolling): its looping animations stop, they recomputed the style at every frame. */
function usePauseWhenHidden(ref: { current: HTMLElement | null }, plain: boolean) {
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => { element.toggleAttribute("data-offscreen", !entry.isIntersecting); });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, plain]);
}

/** Makes the avatar move with the voice: the loudness of what is heard sets the amplitude, two oscillations of different periods avoid a metronome-like sway. */
function useTalkingMotion(active: boolean) {
  const avatar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = avatar.current;
    const style = element?.style;
    if (!active || !style || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let energy = 0;
    let mouth = 0;
    let bow = 0;
    let lookUntil = 0;
    let last = performance.now();
    const move = (now: number) => {
      const elapsed = Math.max(0, now - last) / 1000;
      const level = voiceLevel();
      last = now;
      energy += (level - energy) * (1 - Math.exp(-elapsed * (level > energy ? TALK_ATTACK : TALK_RELEASE)));
      mouth += (level - mouth) * (1 - Math.exp(-elapsed * (level > mouth ? MOUTH_ATTACK : MOUTH_RELEASE)));
      element.toggleAttribute("data-talking", energy > TALK_QUIET);
      if (voiceNamesMove()) lookUntil = now + LOOK_HOLD_MS;
      const looking = now < lookUntil;
      element.toggleAttribute("data-looking", looking);
      bow += ((looking ? LOOK_BOW : 0) - bow) * (1 - Math.exp(-elapsed * LOOK_SPEED));
      const time = now / 1000;
      style.setProperty("--talk-mouth", Math.max(MOUTH_SHUT, mouth).toFixed(2));
      style.setProperty("--talk-tilt", `${(bow + energy * TALK_TILT * (Math.sin(time * 1.9) + Math.sin(time * 3.1 + 1)) / 2).toFixed(2)}deg`);
      style.setProperty("--talk-lift", `${(-energy * TALK_LIFT * (0.6 + 0.4 * Math.sin(time * 4.3))).toFixed(2)}px`);
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => {
      cancelAnimationFrame(frame);
      element.removeAttribute("data-talking");
      element.removeAttribute("data-looking");
      style.removeProperty("--talk-mouth");
      style.removeProperty("--talk-tilt");
      style.removeProperty("--talk-lift");
    };
  }, [active]);
  return avatar;
}

/** Clickable Galahad: reading of the variation (`play`), cancel cross while it plays (`playing`, return to the position from before), re-reading once finished (`replay`). `active`: a reading is in progress (the rest of the screen then computes only that line). */
export type CoachAvatarAction = {
  state: "play" | "playing" | "replay"; label: string; onToggle: () => void; active?: boolean;
  /** Open variation: what is needed to drive its ‹ › arrows (`ply` of `total`), which the screen places in its action bar, not in the bubble. */
  step?: { prev: () => void; next: () => void; canNext: boolean; ply: number; total: number };
};

/** Coach message bubble (messaging style); `verdict` gives it the colour of that move's badge, `typing` shows the typing indicator in place of the content, `plain` removes the avatar and the name (Galahad disabled), `speech` is the text read aloud if the setting is active. */
/** Size of the last bubble that held text: a bubble without text (resting dots) keeps it, so the layout does not jump from one move to the next. */
let lastTextBubbleSize: { width: number; height: number } | null = null;

export function CoachBubble({ bare = false, keepSize = false, silent = false, tone = "neutral", verdict, typing = false, asleep: sleeping = false, avatarStyle = "merlin", white = false, mood, plain: plainProp = false, speech, lateSpeech, avatarAction, remember = false, pondering = false, children }: { /** Avatar alone, no bubble at all (nothing to say yet). */ bare?: boolean; /** The bubble without text (dots) keeps the size of the last bubble that had some. */ keepSize?: boolean; /** Galahad is thinking (thought bubble) while his text stays displayed. */ pondering?: boolean; tone?: CoachTone; verdict?: string | null; typing?: boolean; asleep?: boolean; avatarStyle?: CoachStyle; white?: boolean; mood?: CoachMood; plain?: boolean; /** Galahad reacts without a word: the bubble stays, with resting dots in place of the text. */ silent?: boolean; speech?: string; lateSpeech?: string; avatarAction?: CoachAvatarAction; remember?: boolean; children?: ReactNode }) {
  // Galahad disabled in the settings: neither avatar nor voice, wherever a bubble appears.
  const { coachVoice, showCoach } = useSettings();
  const plain = plainProp || !showCoach;
  const bubbleRef = useRef<HTMLDivElement>(null);
  const holdsSize = silent || bare || (keepSize && typing);
  useEffect(() => {
    const el = bubbleRef.current;
    if (!el || holdsSize || typing || sleeping || plain) return;
    const measure = () => { lastTextBubbleSize = { width: el.offsetWidth, height: el.offsetHeight }; };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [holdsSize, typing, sleeping, plain]);
  // Review: Galahad's state (mate, in bad shape) and his reactions to mistakes; elsewhere, none.
  const reaction = useContext(LifeReactionContext);
  // Little trick: five quick clicks in a row on the avatar put him to sleep; the slightest following click or key wakes him.
  const [napping, setNapping] = useState(false);
  const taps = useRef({ count: 0, last: 0 });
  const tapAvatar = () => {
    const now = Date.now();
    taps.current = { count: now - taps.current.last <= NAP_TAP_GAP_MS ? taps.current.count + 1 : 1, last: now };
    if (taps.current.count < NAP_TAPS) return false;
    taps.current.count = 0;
    setNapping(true);
    return true;
  };
  useEffect(() => {
    if (!napping) return;
    const wake = () => setNapping(false);
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, wake));
    return () => events.forEach((name) => window.removeEventListener(name, wake));
  }, [napping]);
  const asleep = (sleeping || napping) && !plain;
  // Woken with a start: the effect's cleanup only runs at the end of the sleep.
  const [startled, setStartled] = useState(false);
  useEffect(() => (asleep ? () => setStartled(true) : undefined), [asleep]);
  const [skips, setSkips] = useState(0);
  const spoken = coachVoice && !plain && !typing && !asleep ? speech : undefined;
  const avatar = useTalkingMotion(Boolean(spoken));
  usePauseWhenHidden(avatar, plain);
  const [voiced, setVoiced] = useState<string>();
  // The bubble displayed when the voice is given back: Galahad resumes at the next message, the Listen again button serves to reread this one.
  const unmuted = useRef<string | undefined>(undefined);
  // Bubble already read earlier (remember): neither voice nor waiting for the voice.
  const reread = useRef(false);
  // He does not reread either, on waking, the bubble he had already said before falling asleep.
  const said = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (spoken) said.current = spoken;
    else if (asleep) unmuted.current = said.current;
  }, [spoken, asleep]);
  // The text is written when the voice starts (or after `VOICE_WAIT_MS` if it is late).
  const held = Boolean(spoken) && voiced !== spoken;
  useEffect(() => {
    if (!spoken) return;
    reread.current = remember && readTexts.has(spoken);
    if (spoken === unmuted.current || reread.current) {
      setVoiced(spoken);
      return stopSpeaking;
    }
    const release = () => { setVoiced(spoken); if (remember) readTexts.add(spoken); };
    speak(spoken, release);
    const fallback = window.setTimeout(release, VOICE_WAIT_MS);
    return () => { window.clearTimeout(fallback); stopSpeaking(); };
  }, [spoken]);
  // A line that arrives afterwards is read in sequence, without restarting the bubble from the start.
  useEffect(() => {
    if (spoken && lateSpeech && spoken !== unmuted.current && !reread.current) speakAfter(lateSpeech);
  }, [spoken, lateSpeech]);
  // Enter (computer) triggers Galahad like a click on his avatar, unless Enter already has a meaning elsewhere (field, focused button, dialog, « next » button).
  const avatarToggle = avatarAction && !asleep ? avatarAction.onToggle : null;
  useEffect(() => {
    if (!avatarToggle) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Enter" || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if (event.target instanceof HTMLElement && event.target.closest("button, a, summary, [tabindex], [role='button']")) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog'], button[aria-keyshortcuts='Enter']:not(:disabled)")) return;
      event.preventDefault();
      avatarToggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [avatarToggle]);
  // First-use tooltip: only once, as long as the avatar invites playing the move.
  const [hint, setHint] = useState(() => !avatarHintSeen());
  const hintShown = hint && avatarAction?.state === "play" && !asleep && !plain && !typing;
  const dismissHint = () => { if (hint) { setHint(false); markAvatarHintSeen(); } };
  // It stays until Galahad has been activated (click, touch or Enter: the variation then opens).
  const activated = avatarAction?.state === "playing";
  useEffect(() => { if (activated) dismissHint(); }, [activated]);
  // Positioned on the window (portal): no container with `overflow` can clip it.
  const [hintPos, setHintPos] = useState<{ left: number; top: number; below: boolean; tint: string; arrow: number } | null>(null);
  useLayoutEffect(() => {
    if (!hintShown) { setHintPos(null); return; }
    const place = () => {
      const rect = avatar.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(240, window.innerWidth - 16);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      // Always under the avatar (never above, where it would cover Galahad's text): the only exception,
      // at the very bottom of a screen, where « below » would go out of the window.
      const below = rect.bottom + 52 < window.innerHeight;
      const tint = avatar.current ? getComputedStyle(avatar.current).getPropertyValue("--coach-tint").trim() || getComputedStyle(avatar.current).color : "";
      setHintPos({ left, top: below ? rect.bottom + 10 : rect.top - 10, below, tint, arrow: Math.max(10, Math.min(width - 22, rect.left + rect.width / 2 - left - 6)) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    // The bubble slides in (coach-pop): at the first computation, the avatar is not yet at rest (translateY),
    // which resize/scroll do not signal. It is therefore also recomputed at the end of that animation, and if the bubble
    // then grows (text typed letter by letter) without this (the exercise screen does not scroll), a ResizeObserver follows.
    const message = avatar.current?.closest(".coach-message");
    message?.addEventListener("animationend", place);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(document.body);
    if (message) observer?.observe(message);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); message?.removeEventListener("animationend", place); observer?.disconnect(); };
  }, [hintShown]);
  // Expression of the eye: deduced from the move's class (inaccuracy → sceptical, mistake → annoyed, blunder → furious, as in the exercise), otherwise from the tone (success → delighted); imposed if `mood` is given; asleep takes precedence over everything.
  const expression: CoachMood = asleep ? "sleeping" : typing || pondering ? "thinking" : mood ?? moodForVerdict(verdict, tone);
  // Mate or victory: Galahad first reads his bubble; the animation starts only a moment after the end of writing.
  const [writing, setWriting] = useState(0);
  const reportWriting = useCallback((delta: number) => setWriting((n) => n + delta), []);
  const lifeState = reaction?.life.state;
  const reactionEffect = reaction?.effect;
  // Only a fresh reaction (move just played) waits for the end of reading; on returning to an old position, the state is displayed at once.
  const freshRef = useRef<{ effect: typeof reactionEffect; fresh: boolean }>({ effect: undefined, fresh: false });
  if (freshRef.current.effect !== reactionEffect) freshRef.current = { effect: reactionEffect, fresh: !!reactionEffect && Date.now() - reactionEffect.at <= FRESH_MS };
  const staged = (lifeState === "mated" || lifeState === "won") && freshRef.current.fresh;
  const reading = writing > 0 || held || typing;  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!staged) { setArmed(false); return; }
    // Mate delivered: the crown lands, then the kick reaches its high point right on the « clack » (the animation starts CROWN_LAND_MS + REAR_PEAK_MS earlier); mate suffered: the animation starts at the « clack ».
    const untilClac = reactionEffect ? reactionEffect.at + MATE_CLAC_MS - (lifeState === "won" ? CROWN_LAND_MS + REAR_PEAK_MS : 0) - Date.now() : 0;
    const timer = window.setTimeout(() => setArmed(true), reading ? ARM_MAX_MS : Math.max(ARM_GAP_MS, untilClac));
    return () => window.clearTimeout(timer);
  }, [staged, reading, lifeState, reactionEffect]);
  // Asleep, he keeps his crown (mate delivered) but does not play the fall of the suffered mate; once asleep during a mate delivered, the animation is considered played: on waking, it does not start again (`data-settled`).
  const lifeShown = (staged && !armed) || (asleep && lifeState === "mated") ? undefined : lifeState;
  const shownRef = useRef<{ life?: string; effect?: typeof reactionEffect; asleep: boolean }>({ asleep: false });
  if (!lifeShown) shownRef.current = { asleep: false };
  else if (shownRef.current.life !== lifeShown || shownRef.current.effect !== reactionEffect) shownRef.current = { life: lifeShown, effect: reactionEffect, asleep };
  else if (asleep) shownRef.current.asleep = true;
  const settled = lifeShown === "won" && shownRef.current.asleep;
  return (
    <div className={`coach-message ${asleep ? "asleep" : tone}${plain ? " plain" : ""}${silent ? " silent" : ""}${bare ? " bare" : ""}`} data-verdict={asleep ? undefined : verdict ?? undefined} data-mood={expression} data-style={avatarStyle} data-robot={avatarStyle !== "merlin" ? "" : undefined}>
      {!plain && <span ref={avatar} className="coach-avatar" onMouseDown={(event) => { if (event.detail > 1) event.preventDefault(); }} onAnimationEnd={({ animationName }) => { if (animationName === "coach-startle") setStartled(false); }} data-startled={startled ? "" : undefined} data-white={white && avatarStyle === "cyber" ? "" : undefined} data-mood={expression} data-style={avatarStyle} data-robot={avatarStyle !== "merlin" ? "" : undefined} data-winning={lifeState === "won" && !asleep ? "" : undefined} data-life={lifeShown} data-settled={settled ? "" : undefined}
        {...(avatarAction && !asleep ? {
          role: "button", tabIndex: 0, "aria-label": avatarAction.label, title: `${avatarAction.label} (${L("Entrée", "Enter")})`
, "aria-keyshortcuts": "Enter", "data-action": avatarAction.state,
          // The 5th click puts Galahad to sleep instead of toggling the variation (the 4 previous ones opened and closed it).
          onClick: () => { dismissHint(); if (!tapAvatar()) avatarAction.onToggle(); },
          onKeyDown: (event: KeyboardEvent<HTMLSpanElement>) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); dismissHint(); avatarAction.onToggle(); } },
        } : { "aria-hidden": true, onClick: plain ? undefined : tapAvatar })}>
        <CoachAvatarFor style={avatarStyle} white={white} />
        {asleep && <span className="coach-zzz"><i>z</i><i>Z</i><i>Z</i></span>}
        {avatarAction && !asleep && (
          <>
            <span className="coach-avatar-halo" aria-hidden="true" />
            <span className="coach-avatar-badge-action" aria-hidden="true">{avatarAction.state === "playing" ? <X size={11} /> : avatarAction.state === "replay" ? <RotateCcw size={11} /> : <Play size={11} className="coach-badge-play" />}</span>
          </>
        )}
      </span>}
      {hintShown && hintPos && createPortal(
        <span className="coach-avatar-hint" role="status" data-below={hintPos.below ? "" : undefined} style={{ left: hintPos.left, top: hintPos.top, "--arrow": `${hintPos.arrow}px`, "--coach-tint": hintPos.tint } as CSSProperties}>{L("Touche Galahad pour voir ce coup", "Tap Galahad to see this move")}</span>,
        document.body,
      )}
      {!plain && <span className="coach-tail" aria-hidden="true" />}
      <div className="coach-bubble" ref={bubbleRef} style={holdsSize && lastTextBubbleSize ? { minWidth: lastTextBubbleSize.width, minHeight: lastTextBubbleSize.height } : undefined} data-skipped={skips > 0 ? "" : undefined} data-held={held ? "" : undefined} onClick={() => { setVoiced(spoken); setSkips((count) => count + 1); }}>
        {/* No more « Galahad · Entraîneur » label (the avatar is enough): only the useful information about the voice remains (loading, failure…). */}
        {silent ? (
          <span className="coach-typing" aria-hidden="true"><i /><i /><i /></span>
        ) : typing ? (
          <span className="coach-typing" role="status" aria-label={L("Analyse en cours", "Analysis in progress")}><i /><i /><i /></span>
        ) : <RememberRead.Provider value={remember}><TypingHeld.Provider value={held}><TypingSkips.Provider value={skips}><TypingReport.Provider value={reportWriting}>{children}</TypingReport.Provider></TypingSkips.Provider></TypingHeld.Provider></RememberRead.Provider>}
      </div>
    </div>
  );
}
