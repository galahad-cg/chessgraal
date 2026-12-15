/**
 * Board sounds, entirely synthesised with Web Audio (no file, no third-party licence):
 *  - "move"    : a dull, muffled wooden clack (discreet contact click + short modal resonances of the piece and the board).
 *  - "capture" : a single snapping “tac” (very dry, high-pitched, strong click, almost no bass).
 *  - "castle" / "castleLong" : king then rook, two clacks of the same weight (longer gap and lower rook for long castling).
 *  - "check"   : the capture's “tac”, three times, closer and closer together.
 *  - "mate"    : the check's three “tac”, a short pause, then a single dry, strong, higher “clac” (the finishing blow).
 *  - "resign"  : the king lying down on resignation, a dull shock at the end of its fall then a small rebound.
 */
export type BoardSoundKind = "move" | "capture" | "castle" | "castleLong" | "check" | "mate" | "resign";

/** Duration of the fall of the resigning king (Review animation): the shock sound lands at the end. */
export const RESIGN_FALL_MS = 320;

/** 60 ms of white noise, created once per audio context. */
const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

function noiseBuffer(context: AudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(context);
  if (!buffer) {
    const length = Math.round(context.sampleRate * 0.06);
    buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    noiseBuffers.set(context, buffer);
  }
  return buffer;
}

/**
 * Firefox puts its audio output to sleep after a few seconds of silence; waking it takes longer than a clack lasts, so
 * the first move after a pause was played into the void. Keeping an inaudible signal running keeps the output awake.
 */
export function needsWarmStream(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /firefox/i.test(userAgent);
}

/**
 * Firefox reads `currentTime` on the main thread a little behind the audio thread (measured: a sound scheduled "now" can
 * already be 10 ms into its envelope when it is rendered). The click (8 ms) and the high resonances (12 to 40 ms) are then
 * skipped and only the bass is heard: a muffled, distant clack, or nothing at all. Scheduling slightly ahead cures it.
 */
const FIREFOX_LEAD = 0.05;
export function schedulingLead(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): number {
  return needsWarmStream(userAgent) ? FIREFOX_LEAD : 0;
}

/** -80 dB: far below audibility, yet not digital silence, so the output is never put to sleep. */
const WARM_LEVEL = 0.0001;

/** Starts the inaudible looping signal; returns the function that stops it. */
export function startWarmStream(context: AudioContext): () => void {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const level = context.createGain();
  level.gain.value = WARM_LEVEL;
  source.connect(level);
  level.connect(context.destination);
  source.start();
  return () => {
    try { source.stop(); } catch { /* already stopped */ }
    source.disconnect();
    level.disconnect();
  };
}

export function soundKindForMove(san: string, captured?: boolean): BoardSoundKind {
  if (san.endsWith("#")) return "mate";
  if (san.endsWith("+")) return "check";
  if (san.startsWith("O-O-O")) return "castleLong";
  if (san.startsWith("O-O")) return "castle";
  if (captured === true || san.includes("x")) return "capture";
  return "move";
}


interface Knock {
  /** Offset in seconds. */
  delay?: number;
  /** Multiplies the pitches (tac and body): < 1 lower, > 1 higher. */
  pitch?: number;
  /** Weight of the bass (the piece's “body”) relative to the tac. */
  body?: number;
  /** Multiplies the duration of the resonances: < 1 drier. */
  decay?: number;
  /** Volume of the contact click. */
  click?: number;
  /** Low cut of the click (Hz): lower = duller click, higher = snappier. */
  clickHz?: number;
}

/** Piece placement, “dull and muffled”: very short, little treble, bass. Also used for the two placements of castling. */
const MOVE_KNOCK: Knock = { body: 0.8, decay: 0.3, click: 0.15, clickHz: 1200 };
const MOVE_GAIN = 1.2;
/** Capture, “snapping”: very dry, high-pitched, strong click, almost no bass. Also used for the check, played twice. */
const CAPTURE_KNOCK: Knock = { body: 0.15, decay: 0.28, click: 0.95, clickHz: 3200 };
const CAPTURE_GAIN = 1.1;
const CAPTURE_PITCH = 1.25;

/**
 * Resonances of a struck wooden piece (modal synthesis): inharmonic ratios of a free bar
 * (1; 2.76; 5.40; 8.93), the high modes dying out faster. [ratio, gain, duration in s]
 */
const WOOD_MODES: Array<[number, number, number]> = [[1, 0.5, 0.07], [2.76, 0.32, 0.04], [5.4, 0.16, 0.022], [8.93, 0.08, 0.012]];
const WOOD_BASE_HZ = 620;
/** Low, very brief resonance of the board under the piece (no pitch glide, otherwise it sounds like a “bass drum”). */
const BOARD_HZ = 230;

/** Damped sine wave: 1 ms attack then exponential decay. */
function playMode(context: AudioContext, start: number, freq: number, gain: number, decay: number): void {
  const oscillator = context.createOscillator();
  oscillator.frequency.value = freq;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.linearRampToValueAtTime(gain, start + 0.001);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  oscillator.connect(envelope);
  envelope.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + decay + 0.02);
}

/** Wooden clack: a very short noise click (the contact) + the piece's resonances + the board's. */
function playKnock(context: AudioContext, origin: number, volume: number, { delay = 0, pitch = 1, body = 0.7, decay: ring = 1, click: clickGain = 0.35, clickHz = 2500 }: Knock = {}): void {
  const start = origin + delay;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = clickHz;
  const click = context.createGain();
  click.gain.setValueAtTime(clickGain * volume, start);
  click.gain.exponentialRampToValueAtTime(0.0001, start + 0.008);
  source.connect(filter);
  filter.connect(click);
  click.connect(context.destination);
  source.start(start);
  source.stop(start + 0.02);

  for (const [ratio, gain, decay] of WOOD_MODES) playMode(context, start, WOOD_BASE_HZ * pitch * ratio, gain * volume, decay * ring);
  playMode(context, start, BOARD_HZ * pitch, 0.35 * body * volume, 0.05 * ring);
}

/** Check: the capture's “tac”, three times, closer and closer together. Returns the instant (s) of the last one. */
function playCheck(context: AudioContext, origin: number, volume: number): number {
  let time = 0;
  let gap = 0.17;
  for (let tick = 0; tick < 3; tick++) {
    playKnock(context, origin, volume * CAPTURE_GAIN * (1 - tick * 0.06), { ...CAPTURE_KNOCK, pitch: CAPTURE_PITCH, delay: time });
    if (tick < 2) time += gap;
    gap *= 0.65;
  }
  return time;
}

/** Mate: the check's three “tac”, then, after a short pause, a single dry, louder and higher “clac” (no bass: it would sound like a “boom”). */
function playMate(context: AudioContext, origin: number, volume: number): void {
  const last = playCheck(context, origin, volume);
  playKnock(context, origin, volume * 1.5, { body: 0.1, decay: 0.45, click: 1.2, clickHz: 3800, pitch: 1.7, delay: last + MATE_CLAC_GAP });
}

/** Delay (s) between the check's last “tac” and the mate's “clac”. */
const MATE_CLAC_GAP = 0.38;
/** Instant (ms) of the mate's “clac” after the start of the sound: Galahad's flash lands there, right on the finishing blow. */
export const MATE_CLAC_MS = Math.round((0.17 + 0.17 * 0.65 + MATE_CLAC_GAP) * 1000);

/** Resignation: the lying king touches the board at the end of its fall, a heavy, dull shock then a single small rebound. */
function playResign(context: AudioContext, origin: number, volume: number): void {
  const impact = RESIGN_FALL_MS / 1000;
  playKnock(context, origin, volume * 1.4, { body: 1.6, decay: 0.5, click: 0.1, clickHz: 900, pitch: 0.62, delay: impact });
  playKnock(context, origin, volume * MOVE_GAIN * 0.35, { ...MOVE_KNOCK, delay: impact + 0.11, pitch: 0.95 });
}

export async function playBoardSoundOn(
  context: AudioContext,
  kind: BoardSoundKind,
  volume = 0.9,
): Promise<void> {
  if (context.state !== "running") throw new Error("The audio context is not running.");

  // Each placement varies slightly in pitch and volume: a burst of moves sounds like pieces
  // following one another, not like the same sound repeated.
  const origin = context.currentTime + schedulingLead();
  const pitch = 0.94 + Math.random() * 0.12;
  const level = volume * (0.86 + Math.random() * 0.14);
  switch (kind) {
    case "move":
      playKnock(context, origin, level * MOVE_GAIN, { ...MOVE_KNOCK, pitch: pitch * 0.9 });
      break;
    case "capture":
      // A single dry “tac”: resonances twice as short, more marked click, little bass.
      playKnock(context, origin, level * CAPTURE_GAIN, { ...CAPTURE_KNOCK, pitch: pitch * CAPTURE_PITCH });
      break;
    // Castling: the king is set down, then the rook, two clacks of the same weight.
    // The long-castling rook travels further: longer gap and a slightly lower placement.
    case "castle":
      playKnock(context, origin, level * MOVE_GAIN, { ...MOVE_KNOCK, pitch: pitch * 0.9 });
      playKnock(context, origin, level * MOVE_GAIN * 0.95, { ...MOVE_KNOCK, delay: 0.09, pitch: pitch * 0.86 });
      break;
    case "castleLong":
      playKnock(context, origin, level * MOVE_GAIN, { ...MOVE_KNOCK, pitch: pitch * 0.9 });
      playKnock(context, origin, level * MOVE_GAIN * 0.95, { ...MOVE_KNOCK, delay: 0.13, pitch: pitch * 0.81 });
      break;
    case "check":
      playCheck(context, origin, volume);
      break;
    case "mate":
      playMate(context, origin, volume);
      break;
    case "resign":
      playResign(context, origin, volume);
      break;
  }
}
