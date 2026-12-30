import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { prefersReducedMotion } from "../../lib/mobile";
import { FRESH_MS, LifeReactionContext } from "../review/GalahadReactions";
import { MATE_CLAC_MS } from "../../lib/boardSound";
import { ChevronDown, Play, RotateCcw, X } from "lucide-react";
import { useSettings } from "../../hooks/useSettings";
import { useEngineBusy } from "../../hooks/useEngineBusy";
import { useMoreBelow } from "./useMoreBelow";
import { glossarySegments, type GlossaryEntry } from "../../lib/glossary";
import { frenchSan } from "../../lib/reviewFormat";
import { isTypingTarget } from "../../lib/keyboard";
import { L } from "../../lib/hints/core";
import { BOARD_KNIGHT, KNIGHT_EYE, KNIGHT_LIPS, KNIGHT_LIPS_WIDTH, KNIGHT_MARKS, KNIGHT_SQUASH } from "../../lib/boardPieces";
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

/** Galahad's silhouette: knight's head in profile, nape and neck. */
const KNIGHT_PATH = BOARD_KNIGHT.shape.body;
/** Places the knight in the disc, with the proportions of the board's knight. Framed as a bust: the head carries the expression, so it fills the disc down to the collar and the base is left out, below the edge. */
const KNIGHT_PLACE = `translate(16 16) scale(1.08 ${(1.08 * KNIGHT_SQUASH).toFixed(3)}) translate(-16 -14.5)`;
/** Places the crown on the head; its height makes up for the knight's, so that it keeps its own shape. */
const CROWN_PLACE = `translate(16.5 6.8) rotate(4) scale(.75 ${(0.75 / KNIGHT_SQUASH).toFixed(3)})`;
/** Avatar frame: clipped disc, animated silhouette (`coach-knight`); the eye carries `coach-knight-eye` and takes the mood colour. */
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
      {/* Framed on the head (see KNIGHT_PLACE); the disc clips whatever the animations push past its edge. */}
      {/* Rear points of the crown: behind the knight, so that he has his head inside. */}
      <g className="coach-flip"><g transform={KNIGHT_PLACE}><g className="coach-talk"><g className="coach-knight"><CoachCrown back placement={CROWN_PLACE} /></g></g></g></g>
      {/* Engraved board: solid disc, raised rim, cream graduations (outlined in black to stay legible) that turn gently. */}
      <circle cx="16" cy="16" r="15.6" fill={`url(#${plate})`} stroke="none" />
      <circle cx="16" cy="16" r="15.2" stroke={`url(#${bevel})`} strokeWidth="1" pointerEvents="none" />
      <circle className="coach-ring" cx="16" cy="16" r="14" style={{ stroke: "var(--av-ring-out, #000)" }} strokeOpacity=".55" strokeWidth="1.4" strokeDasharray="5 2.4 1.5 2.4" pointerEvents="none" />
      <circle className="coach-ring" cx="16" cy="16" r="14" style={{ stroke: "var(--av-ring, #e6d8bd)" }} strokeWidth=".6" strokeDasharray="5 2.4 1.5 2.4" pointerEvents="none" />
      {/* The knight casts a sharp drop shadow on the board. */}
      <g clipPath={`url(#${disc})`}><g className="coach-flip"><g transform={KNIGHT_PLACE}><g className="coach-talk"><g className="coach-knight">
        {/* Drop shadow: same shape as the knight, offset (black in a dark theme, light brown in a light theme). */}
        <path d={KNIGHT_PATH} stroke="none" style={{ fill: "var(--av-hard-fill, #000)", opacity: "var(--av-hard, .5)" }} transform="translate(2 2.4)" />
        {children(`url(#${shape})`)}
        {/* Best-move glint on the knight: a bright flash sweeps over the head (invisible outside that mood). */}
        <g clipPath={`url(#${shape})`} pointerEvents="none"><rect className="coach-knight-glint" x="-2" y="0" width="5" height="34" fill="#fff" stroke="none" transform="skewX(-22)" /></g>
        {/* Furious: small wisps of smoke come out of the muzzle (invisible outside that mood). */}
        <g className="coach-smoke" pointerEvents="none">{[0, 1, 2].map((i) => <circle key={i} cx="8.1" cy="14.6" r="1.1" />)}</g>
      </g></g></g></g></g>
      {/* The crown follows the head: same groups as the knight, but outside the disc that would clip its points. */}
      <g className="coach-flip"><g transform={KNIGHT_PLACE}><g className="coach-talk"><g className="coach-knight"><CoachCrown placement={CROWN_PLACE} /></g></g></g></g>
    </svg>
  );
}

/** Centre of the knight's eye (middle of its box), the fixed pivot of the blink. */
const KNIGHT_EYE_PIVOT = [14.5, 11.35] as const;

/** The knight's eye: blinks at random intervals (sometimes twice in a row). */
function RobotEye({ children }: { children: ReactNode }) {
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (prefersReducedMotion()) return;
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
  // Scales around the eye's own point (see `.coach-robot-blink`), never around the box of the group.
  const [x, y] = KNIGHT_EYE_PIVOT;
  const style = { "--eye-x": `${x}px`, "--eye-y": `${y}px`, transform: `translate(${x}px, ${y}px) scale(1, ${blink ? 0.04 : 1}) translate(${-x}px, ${-y}px)` } as CSSProperties;
  return <g className="coach-robot-blink" style={style}>{children}</g>;
}

/** Galahad's avatar, a robot knight: the board's knight in the player's colour, only the eye stays his. */
export function CoachCyberAvatar({ white = false }: { white?: boolean }) {
  const { shape } = BOARD_KNIGHT;
  const side = white ? "w" : "b";
  const colors = BOARD_KNIGHT.colors[side];
  // Same --pc-* variables as the board pieces: the knight follows the colour theme, falling back on the original steel.
  const c = (name: keyof typeof colors) => `var(--pc-${side}-${name}, ${colors[name]})`;
  // The closed mouth is a light line like the brow and the nostril, on both knights.
  const lips = { stroke: c("detail") };
  return (
    <RobotFrame>{() => (<>
      <path d={shape.body} style={{ stroke: "var(--pc-outline, #0a1018)", strokeWidth: "var(--pc-outline-w, 2.6)" }} />
      <path d={shape.body} style={{ fill: c("fill") }} />
      <path d={shape.shade} style={{ fill: c("shade") }} />
      <path d={shape.shine} style={{ fill: c("shine") }} />
      <path d={shape.body} style={{ stroke: c("rim") }} strokeWidth="1.1" />
      <path d={KNIGHT_MARKS} style={{ stroke: c("detail") }} strokeWidth=".8" />
      <RobotEye>
        <g className="coach-knight-eye">
          <path className="coach-iris" d={KNIGHT_EYE} />
          {/* Two facets, as on a cut stone: the brow shades the top, the light catches the bottom. */}
          <path className="coach-iris-shade" d="M11.89 12.6L13.46 9.9 17.12 10.6 16.72 11.45 13.76 11Z" />
          <path className="coach-iris-shine" d="M11.89 12.6L13.76 11 14.62 11.13 13.38 12.8Z" />
        </g>
      </RobotEye>
      {/* Mate suffered: the eye turns into a cross (displayed by the CSS only in that state). */}
      <path className="coach-ko" d="M11.72 9.8L15.34 13.2M15.34 9.8L11.72 13.2" strokeWidth="1.6" />
      {/* Open, it takes the place of the closed lips and follows the voice. Drawn flat from the corner, then tilted along the jaw: it opens by a vertical scale, which would flatten a slanted drawing. */}
      <g transform="translate(10.78 15.2) rotate(-22) scale(.95 1)">
        <g className="coach-mouth">
          <path className="coach-mouth-inside" d="M0 0C-1.3 .35 -2.8 .3 -4 -.05C-4.1 .8 -3.5 1.5 -2.5 1.55C-1.3 1.6 -.4 .9 0 0Z" />
          <path className="coach-tongue" d="M-3.65 1.05C-3 .7 -1.6 .6 -.75 .95C-1.2 1.4 -1.8 1.58 -2.5 1.55C-3 1.53 -3.4 1.35 -3.65 1.05Z" />
        </g>
        {/* Pleased, or mate delivered: the smile takes the place of the closed lips (displayed by the CSS only in those states). */}
        <path className="coach-smile" style={lips} strokeWidth={KNIGHT_LIPS_WIDTH} d="M-3.7 .05Q-2.1 .65 -.9 -.4" />
      </g>
      <path className="coach-lips" d={KNIGHT_LIPS} style={lips} strokeWidth={KNIGHT_LIPS_WIDTH} />
    </>)}</RobotFrame>
  );
}

/** Galahad's avatar alone (without a bubble): loading, language choice, library, error screen. */
export function CoachAvatarBadge({ size = 56 }: { size?: number }) {
  const thinking = useEngineBusy();
  return (
    <span className="coach-message coach-avatar-badge" style={{ "--coach-size": `${size}px`, animation: "none" } as CSSProperties} aria-hidden="true">
      <span className="coach-avatar" data-thinking={thinking ? "" : undefined} data-mood="neutral" data-robot="">
        <CoachCyberAvatar />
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
/** Mate or victory: the animation starts `ARM_GAP_MS` after the end of writing, and never before the “clack” of the mate sound (mate suffered: the animation starts there; mate delivered: the kick peaks there); at `ARM_MAX_MS` if the bubble is late. */
const ARM_GAP_MS = 150;
const ARM_MAX_MS = 10000;
/** Duration of the crown's fall until it touches the head (delay + 65% of `life-crown`, see 05-coach-galahad.css). */
const CROWN_LAND_MS = 700;
/** Delay between the start of the kick and its high point (16% of `coach-rear`, which starts at the same moment the crown lands): this high point is what falls on the “clack”. */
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

/** For each segment: true if it is a term of the “Motif : Fourchette · Clouage.” list (the sentence that names the motif), not a term of the comment. */
function motifTerms(segments: ReturnType<typeof glossarySegments>): boolean[] {
  let before = "";
  return segments.map((segment) => {
    const isTerm = typeof segment !== "string";
    const flag = isTerm && /(?:Motif|Theme)[^.:]*:[^.]*$/.test(before);
    before += isTerm ? segment.text : segment;
    return flag;
  });
}

/** Writes the text character by character, after `delay` ms; the rest is made invisible so that the bubble keeps its final size. */
export function TypedText({ text: raw, className, delay = 0, after }: { text: string; className?: string; delay?: number; /** Placed after the text once written (badge next to the title). */ after?: ReactNode }) {
  const text = plainCoachText(frenchSan(raw));
  const [count, setCount] = useState(0);
  const [begun, setBegun] = useState<string | null>(null);
  const skips = useContext(TypingSkips);
  const remember = useContext(RememberRead);
  const seenSkips = useRef(skips);
  // Writing off: the text is there from the first render, with no extra rendering (they add up while a held ‹ scrolls through the moves).
  const still = !textTyping || prefersReducedMotion();
  // A text already started is not erased if the voice restarts for a line added to the bubble.
  const waiting = useContext(TypingHeld) && !still && begun !== text;
  // Before display: a new text must not appear a whole frame before being written.
  useLayoutEffect(() => {
    const skipped = seenSkips.current !== skips;
    seenSkips.current = skips;
    if (still) return;
    const instant = skipped || (remember && readTexts.has(text));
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
  }, [text, delay, skips, waiting, still]);
  // The open term belongs to its text: a new one (another move) has none from its first render, otherwise the illustration reopens and freezes the board.
  const [opened, setOpened] = useState<{ term: string; text: string } | null>(null);
  if (opened && opened.text !== text) setOpened(null);
  const openTerm = opened?.text === text ? opened.term : null;
  const segments = useMemo(() => glossarySegments(text), [text]);
  const motifFlags = useMemo(() => motifTerms(segments), [segments]);
  const written = still || count >= text.length;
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
            <button key={i} type="button" className={motifFlags[i] ? "gloss-term" : "gloss-term gloss-chip"} aria-expanded={openTerm === segment.entry.name} onClick={(event) => { event.stopPropagation(); setOpened(openTerm === segment.entry.name ? null : { term: segment.entry.name, text }); }}>{segment.text}</button>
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
    const shown = part.slice(0, Math.max(0, (still ? text.length : count) - start));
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

/** Reactions that move the head by themselves: the voice then drives the mouth only, two movements added on one head pushed it out of the disc. */
const HEAD_REACTIONS = new Set(["coach-recoil", "coach-skeptic", "coach-annoyed", "coach-rear", "coach-startle", "life-fall"]);
/** Speed at which the sway of the voice gives way to a reaction, then comes back, per second. */
const SWAY_YIELD = 20;
const SWAY_RETURN = 4;

/** Avatar scrolled out of sight: its looping animations stop, they recomputed the style at every frame. */
function usePauseWhenHidden(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => { element.toggleAttribute("data-offscreen", !entry.isIntersecting); });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
}

/** Makes the avatar move with the voice: the loudness of what is heard sets the amplitude, two oscillations of different periods avoid a metronome-like sway. */
function useTalkingMotion(active: boolean) {
  const avatar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = avatar.current;
    const style = element?.style;
    if (!active || !style || prefersReducedMotion()) return;
    // A reaction may already be playing when the voice starts: the running ones are read once, then followed by their events.
    const reactions = new Set<string>();
    const nameOf = (animation: Animation) => (animation as CSSAnimation).animationName;
    element.getAnimations?.({ subtree: true }).forEach((animation) => { if (animation.playState === "running" && HEAD_REACTIONS.has(nameOf(animation))) reactions.add(nameOf(animation)); });
    const onStart = ({ animationName }: AnimationEvent) => { if (HEAD_REACTIONS.has(animationName)) reactions.add(animationName); };
    const onStop = ({ animationName }: AnimationEvent) => { reactions.delete(animationName); };
    element.addEventListener("animationstart", onStart);
    element.addEventListener("animationend", onStop);
    element.addEventListener("animationcancel", onStop);
    const stopWatching = () => {
      element.removeEventListener("animationstart", onStart);
      element.removeEventListener("animationend", onStop);
      element.removeEventListener("animationcancel", onStop);
    };
    let frame = 0;
    let energy = 0;
    let mouth = 0;
    let bow = 0;
    let lookUntil = 0;
    let sway = 1;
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
      const reacting = reactions.size > 0;
      sway += ((reacting ? 0 : 1) - sway) * (1 - Math.exp(-elapsed * (reacting ? SWAY_YIELD : SWAY_RETURN)));
      const time = now / 1000;
      style.setProperty("--talk-mouth", Math.max(MOUTH_SHUT, mouth).toFixed(2));
      style.setProperty("--talk-tilt", `${(sway * (bow + energy * TALK_TILT * (Math.sin(time * 1.9) + Math.sin(time * 3.1 + 1)) / 2)).toFixed(2)}deg`);
      style.setProperty("--talk-lift", `${(-sway * energy * TALK_LIFT * (0.6 + 0.4 * Math.sin(time * 4.3))).toFixed(2)}px`);
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => {
      cancelAnimationFrame(frame);
      stopWatching();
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

/** Coach message bubble (messaging style); `verdict` gives it the colour of that move's badge, `typing` shows the typing indicator in place of the content, `speech` is the text read aloud if the setting is active. */
/** Size of the last bubble that held text: a bubble without text (resting dots) keeps it, so the layout does not jump from one move to the next. */
let lastTextBubbleSize: { width: number; height: number } | null = null;

export function CoachBubble({ bare = false, keepSize = false, silent = false, tone = "neutral", verdict, typing = false, asleep: sleeping = false, white = false, mood, speech, lateSpeech, avatarAction, remember = false, children }: { /** Avatar alone, no bubble at all (nothing to say yet). */ bare?: boolean; /** The bubble without text (dots) keeps the size of the last bubble that had some. */ keepSize?: boolean; tone?: CoachTone; verdict?: string | null; typing?: boolean; asleep?: boolean; white?: boolean; mood?: CoachMood; /** Galahad reacts without a word: the bubble stays, with resting dots in place of the text. */ silent?: boolean; speech?: string; lateSpeech?: string; avatarAction?: CoachAvatarAction; remember?: boolean; children?: ReactNode }) {
  const { coachVoice } = useSettings();
  const bubbleRef = useRef<HTMLDivElement>(null);
  useMoreBelow(bubbleRef);
  const holdsSize = silent || bare || (keepSize && typing);
  useEffect(() => {
    const el = bubbleRef.current;
    if (!el || holdsSize || typing || sleeping) return;
    const measure = () => { lastTextBubbleSize = { width: el.offsetWidth, height: el.offsetHeight }; };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [holdsSize, typing, sleeping]);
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
  const asleep = sleeping || napping;
  // Woken with a start: the effect's cleanup only runs at the end of the sleep.
  const [startled, setStartled] = useState(false);
  useEffect(() => (asleep ? () => setStartled(true) : undefined), [asleep]);
  const [skips, setSkips] = useState(0);
  const spoken = coachVoice && !typing && !asleep ? speech : undefined;
  const avatar = useTalkingMotion(Boolean(spoken));
  // Voice off: nothing opens his mouth any more, his reactions do (see `data-voiceless` in 05-coach-galahad.css). With the voice on they leave it alone, otherwise they would start again at each pause.
  const voiceless = !coachVoice;
  usePauseWhenHidden(avatar);
  const thinking = useEngineBusy();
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
  // Enter (computer) triggers Galahad like a click on his avatar, unless Enter already has a meaning elsewhere (field, focused button, dialog, “next” button).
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
  // Expression of the eye: deduced from the move's class (inaccuracy → sceptical, mistake → annoyed, blunder → furious, as in the exercise), otherwise from the tone (success → delighted); imposed if `mood` is given; asleep takes precedence over everything.
  const expression: CoachMood = asleep ? "sleeping" : typing ? "thinking" : mood ?? moodForVerdict(verdict, tone);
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
    // Mate delivered: the crown lands, then the kick reaches its high point right on the “clack” (the animation starts CROWN_LAND_MS + REAR_PEAK_MS earlier); mate suffered: the animation starts at the “clack”.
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
    <div className={`coach-message ${asleep ? "asleep" : tone}${silent ? " silent" : ""}${bare ? " bare" : ""}`} data-verdict={asleep ? undefined : verdict ?? undefined} data-mood={expression} data-robot="">
      <span ref={avatar} className="coach-avatar" data-thinking={thinking ? "" : undefined} onMouseDown={(event) => { if (event.detail > 1) event.preventDefault(); }} onAnimationEnd={({ animationName }) => { if (animationName === "coach-startle") setStartled(false); }} data-startled={startled ? "" : undefined} data-voiceless={voiceless ? "" : undefined} data-white={white ? "" : undefined} data-mood={expression} data-robot="" data-winning={lifeState === "won" && !asleep ? "" : undefined} data-life={lifeShown} data-settled={settled ? "" : undefined}
        {...(avatarAction && !asleep ? {
          role: "button", tabIndex: 0, "aria-label": avatarAction.label, title: `${avatarAction.label} (${L("Entrée", "Enter")})`
, "aria-keyshortcuts": "Enter", "data-action": avatarAction.state,
          // The 5th click puts Galahad to sleep instead of toggling the variation (the 4 previous ones opened and closed it).
          onClick: () => { if (!tapAvatar()) avatarAction.onToggle(); },
          onKeyDown: (event: KeyboardEvent<HTMLSpanElement>) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); avatarAction.onToggle(); } },
        } : { "aria-hidden": true, onClick: tapAvatar })}>
        <CoachCyberAvatar white={white} />
        {asleep && <span className="coach-zzz"><i>z</i><i>Z</i><i>Z</i></span>}
        {avatarAction && !asleep && (
          <>
            <span className="coach-avatar-badge-action" aria-hidden="true">{avatarAction.state === "playing" ? <X size={11} /> : avatarAction.state === "replay" ? <RotateCcw size={11} /> : <Play size={11} className="coach-badge-play" />}</span>
          </>
        )}
      </span>
      <span className="coach-tail" aria-hidden="true" />
      <div className="coach-bubble" ref={bubbleRef} style={holdsSize && lastTextBubbleSize ? { minWidth: lastTextBubbleSize.width, minHeight: lastTextBubbleSize.height } : undefined} data-skipped={skips > 0 ? "" : undefined} data-held={held ? "" : undefined} onClick={() => { setVoiced(spoken); setSkips((count) => count + 1); }}>
        {/* No more “Galahad · Entraîneur” label (the avatar is enough): only the useful information about the voice remains (loading, failure…). */}
        {silent ? (
          <span className="coach-typing" aria-hidden="true"><i /><i /><i /></span>
        ) : typing ? (
          <span className="coach-typing" role="status" aria-label={L("Analyse en cours", "Analysis in progress")}><i /><i /><i /></span>
        ) : <RememberRead.Provider value={remember}><TypingHeld.Provider value={held}><TypingSkips.Provider value={skips}><TypingReport.Provider value={reportWriting}>{children}</TypingReport.Provider></TypingSkips.Provider></TypingHeld.Provider></RememberRead.Provider>}
        <span className="coach-more-below" aria-hidden="true"><span><ChevronDown size={14} strokeWidth={2.75} /></span></span>
      </div>
    </div>
  );
}
