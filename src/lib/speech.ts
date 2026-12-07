import { plainCoachText } from "./coachText";
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { getActiveLanguage, type Language } from "../i18n";
import { frenchSan } from "./reviewFormat";
import { spokenClauses, spokenSpelling } from "./spokenSpelling";

const PIECE_WORDS: Record<Language, Record<string, string>> = {
  fr: { R: "roi", D: "dame", T: "tour", F: "fou", C: "cavalier" },
  en: { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight" },
};
/** Words said for a move, by language: capture, check, mate, castling, promotion. */
const MOVE_WORDS: Record<Language, { takes: string; check: string; mate: string; short: string; long: string; promotion: string }> = {
  fr: { takes: "prend", check: "échec", mate: "échec et mat", short: "petit roque", long: "grand roque", promotion: "promotion" },
  en: { takes: "takes", check: "check", mate: "checkmate", short: "castles kingside", long: "castles queenside", promotion: "promotes to" },
};
const MOVES: Record<Language, RegExp> = {
  fr: /(?<![\p{L}\d])(?:(O-O(?:-O)?)|([RDTFC]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([DTFC]))?)([+#]?)(?![\p{L}\d])/gu,
  en: /(?<![\p{L}\d])(?:(O-O(?:-O)?)|([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?)([+#]?)(?![\p{L}\d])/gu,
};
/** The voice must pause before the announced move; the « | » avoids the long gap of a real comma, see `spokenClauses`. */
const MOVE_ANNOUNCES: Record<Language, RegExp> = {
  fr: /\bIl (répond|joue) (?=O-O|[RDTFC]?[a-h]?[1-8]?x?[a-h][1-8])/g,
  en: /\bThey (reply|play) (?=O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8])/g,
};
/** A move number (« 9. », « 3… ») is read on screen, not aloud; a digit ending a square or a sentence about « coup 12. » stays. */
const MOVE_NUMBERS = /(?<![\p{L}\d.,])(?<!(?:coup|move) )\d+ ?(?:\.{1,3}|…) ?(?=(?:O-O|[KQRBNDTFC]?[a-h]?[1-8]?x?[a-h][1-8])(?![\p{L}\d]))/gu;
/** The voice always reads « 1 » as masculine. */
const FEMININE_ONE = /(?<![\d,])1 (?=(?:fois|cases?|pièces?|menaces?)\b)/g;

const listeners = new Set<() => void>();
/** Android: the phone's voice (Capacitor plugin); elsewhere, the browser's (Web Speech). */
const ANDROID = Capacitor.getPlatform() === "android";
const NATIVE_RATE = 1.1;
/** The system voice does not give its samples, but the engine announces each word as it pronounces it (`onRangeStart`, `onboundary`). */
const SYLLABLE_MS = 170 / NATIVE_RATE;
let wordAt = 0;
let wordSyllables = 1;
let wordListening = false;
/** Syllables of a French word, estimated from the vowel groups (the final silent « e » does not count): they set the back-and-forth of the mouth. */
export function countSyllables(word: string): number {
  const lower = word.toLowerCase().replace(/[^a-zàâäéèêëîïôöùûüœç0-9]/g, "");
  if (!lower) return 1;
  if (/^\d+$/.test(lower)) return Math.min(4, Math.ceil(lower.length / 2) + 1);
  const groups = lower.match(/[aeiouyàâäéèêëîïôöùûüœ]+/g)?.length ?? 1;
  return Math.max(1, groups - (groups > 1 && /[^aeiouyàâäéèêëîïôöùûüœ]e(s|nt)?$/.test(lower) ? 1 : 0));
}
function listenToWords(): void {
  if (wordListening) return;
  wordListening = true;
  void TextToSpeech.addListener("onRangeStart", ({ spokenWord }) => {
    wordAt = Date.now();
    wordSyllables = countSyllables(spokenWord);
  }).catch(() => { wordListening = false; });
}
let speaking = 0;
let playing = false;
let naming = false;
/** What Galahad has already begun to say of the current bubble. */
let said = "";
let onStart: (() => void) | null = null;

/** The text read by the voice, without its breaks. */
const bareWords = (text: string) => text.replace(/[|\s]/g, "");

/** Each sign of a square is read separately (« e| 4| »), so that the voice spells « é quatre » instead of linking the letter to the digit. */
const signs = (square = "") => [...square].map((sign) => `${sign}|`);

/** The « | » separates the pieces, see `spokenClauses`; without a piece, the first « | » detaches the square from the preceding word. */
function spokenMove(piece: string, from: string, take: string, to: string, language: Language): string {
  const word = PIECE_WORDS[language][piece];
  const takes = MOVE_WORDS[language].takes;
  const opening = from ? [`${word ?? ""}|`, ...signs(from), take && `${takes}|`] : [`${[word, take && takes].filter(Boolean).join(" ")}|`];
  return [...opening, ...signs(to)].filter(Boolean).join(" ");
}

/** Parts of a bubble to read, one per line; empty lines disappear. */
export const spokenLines = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join("\n");

/** Galahad's text (moves in English SAN, as in `hints.ts`) as it must be pronounced: « Dxf3+ » becomes « dame prend f3 échec », « Qxf3+ » « queen takes f3 check ». */
export function speakableText(text: string): string {
  const language = getActiveLanguage();
  const words = MOVE_WORDS[language];
  const french = language === "fr";
  return plainCoachText(frenchSan(text))
    .replace(MOVE_NUMBERS, "")
    .replace(MOVE_ANNOUNCES[language], french ? "Il $1,| " : "They $1,| ")
    .replace(/\.? [·—] /g, ", ")
    .replace(MOVES[language], (_move, castle, piece, from, take, to, promotion, mark) => [
      castle ? (castle === "O-O" ? words.short : words.long) : spokenMove(piece, from, take, to, language),
      promotion && `${words.promotion} ${PIECE_WORDS[language][promotion]}`,
      mark && `${mark === "#" ? words.mate : words.check}|`,
    ].filter(Boolean).join(" "))
    .replace(french ? /\bcolonne ([a-h])\b/g : /\b([a-h])-file\b/g, french ? "colonne| $1|" : "$1| file")
    // Numbers are written with a point; the French voice has to say « virgule ».
    .replace(french ? /(\d)\.(\d)/g : /(?!)/g, "$1,$2")
    .replace(french ? FEMININE_ONE : /(?!)/g, "une ")
    .replace(/(\d)\/(\d)/g, french ? "$1 sur $2" : "$1 of $2")
    .replace(/\s*\n+\s*/g, ". ")
    .replace(/([.!?:;,])\. /g, "$1 ")
    .replace(/\s+\|/g, "|")
    .replace(/\|+/g, "|")
    .replace(/^\|\s*/, "")
    // Punctuation stays in the piece it follows, to fix the pause; a question keeps its digit with it.
    .replace(/\|\s*([.,:;!]+)/g, "$1|")
    .replace(/\|\s*\?/g, " ?");
}

/** What Galahad adds once his bubble is finished; `finished`: the whole bubble has been said. */
let tail: string | null = null;
let finished = false;

function sayTail(): void {
  if (tail === null) return;
  speak(tail);
}

/** Is Galahad naming a move? */
export const voiceNamesMove = () => playing && naming;

/** Is Galahad speaking? */
export const voiceSpeaking = () => playing;

/** Has the voice reached these words of the bubble? `words` is written as in Galahad's text. */
export const voiceReached = (words: string) => said.includes(bareWords(spokenSpelling(speakableText(words))));

/** Strength of what is heard at this instant, from 0 to 1: Galahad moves with his voice, and stops when it pauses. */
export function voiceLevel(): number {
  if (!playing) return 0;
  // No word announced (engine without landmarks): a back-and-forth.
  if (!wordAt) return 0.4 + 0.6 * Math.abs(Math.sin(Date.now() / 120));
  // One opening per syllable of the current word, then mouth closed until the next word: commas and sentence ends are visible.
  const since = Date.now() - wordAt;
  return since > wordSyllables * SYLLABLE_MS ? 0 : Math.abs(Math.sin((Math.PI * since) / SYLLABLE_MS)) ** 0.7;
}

export function subscribeVoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Can the device speak? If not (browser without speech synthesis), there is no point waiting for the voice. */
export const voiceAvailable = (): boolean => ANDROID || typeof speechSynthesis !== "undefined";

/** Reads the text aloud, cutting off the reading in progress. `started` is called when the voice starts. */
export function speak(text: string, started?: () => void): void {
  stopSpeaking();
  if (!ANDROID && typeof speechSynthesis === "undefined") return started?.();
  onStart = started ?? null;
  void speakNatively(speaking, speakableText(text));
}

/** Erases what the model's old voice left on the device (about 400 MB of cache); no effect if there is nothing. */
export function forgetModelVoice(): void {
  try { localStorage.removeItem("chessgraal-voice-engine-v1"); } catch { /* stockage indisponible */ }
  try { void globalThis.caches?.delete("chessgraal-galahad-voice-v1").catch(() => undefined); } catch { /* no Cache Storage */ }
  try {
    for (const name of ["chessgraal-voice-v1", "chessgraal-voice-v2"]) globalThis.indexedDB?.deleteDatabase(name);
  } catch { /* no IndexedDB */ }
}

/** The French key keeps its original name; each language remembers its own voice. */
const nativeVoiceKey = () => (getActiveLanguage() === "fr" ? "chessgraal-native-voice-v1" : `chessgraal-native-voice-${getActiveLanguage()}-v1`);
/** Google TTS French voices reputed to be male (suffix of their identifier): chosen by default, Galahad being a man. */
const MALE_VOICE = /-(frb|frd|gbb|gbd|rjs)-|\b(henri|paul|claude|antoine|thierry|jerome|jérôme|remy|rémy|guillaume|maxime|male|homme|daniel|george|arthur|oliver|ryan|james)\b/i;
/** Voice language: French (France) or British English, like Galahad's text. */
const voiceLanguage = () => (getActiveLanguage() === "fr" ? { prefix: "fr", tag: "fr-FR" } : { prefix: "en", tag: "en-GB" });
export type PhoneVoice = { name: string; index: number };
const phoneVoices = new Map<Language, Promise<PhoneVoice[]>>();
/** Keeps the voices of the active language, the British ones first (the sort is stable: the device's order is otherwise kept). */
function ofLanguage(voices: { lang: string; voiceURI?: string; name: string }[]): PhoneVoice[] {
  const { prefix, tag } = voiceLanguage();
  const normal = (lang: string) => lang.toLowerCase().replace("_", "-");
  return voices
    .flatMap((voice, index) => (normal(voice.lang).startsWith(prefix) ? [{ name: voice.voiceURI || voice.name, index, exact: normal(voice.lang) === tag.toLowerCase() }] : []))
    .sort((a, b) => Number(b.exact) - Number(a.exact))
    .map(({ name, index }) => ({ name, index }));
}

/** Browser voices: the list sometimes arrives after the first call (`voiceschanged`), we wait for it a short moment. */
function browserVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === "undefined") return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { speechSynthesis.removeEventListener("voiceschanged", done); window.clearTimeout(timer); resolve(speechSynthesis.getVoices()); };
    const timer = window.setTimeout(done, 1500);
    speechSynthesis.addEventListener("voiceschanged", done);
  });
}

/** Voices of the active language (French or English) installed on the phone or the browser; `index` is their rank in the device's full list. */
export function listPhoneVoices(): Promise<PhoneVoice[]> {
  if (!ANDROID) return browserVoices().then(ofLanguage);
  const language = getActiveLanguage();
  if (!phoneVoices.has(language)) phoneVoices.set(language, TextToSpeech.getSupportedVoices().then(({ voices }) => ofLanguage(voices)).catch(() => []));
  return phoneVoices.get(language)!;
}

/** Reads a piece with the system voice; when the engine announces its words, `wordAt` follows Galahad's mouth. */
function sayWithSystem(text: string, voice: number | undefined): Promise<void> {
  if (ANDROID) return TextToSpeech.speak({ text, lang: voiceLanguage().tag, rate: NATIVE_RATE, pitch: 1, volume: 1, queueStrategy: 1, ...(voice === undefined ? {} : { voice }) });
  return new Promise((resolve, reject) => {
    if (typeof speechSynthesis === "undefined") return reject(new Error("Pas de synthèse vocale"));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voiceLanguage().tag;
    utterance.rate = NATIVE_RATE;
    const picked = voice === undefined ? undefined : speechSynthesis.getVoices()[voice];
    if (picked) utterance.voice = picked;
    utterance.onboundary = ({ charIndex }) => {
      const word = text.slice(charIndex).match(/^[^\s]+/)?.[0] ?? "";
      wordAt = Date.now();
      wordSyllables = countSyllables(word);
    };
    utterance.onend = () => resolve();
    utterance.onerror = (event) => (event.error === "canceled" || event.error === "interrupted" ? resolve() : reject(event));
    speechSynthesis.speak(utterance);
  });
}

const readVoiceChoice = () => { try { return localStorage.getItem(nativeVoiceKey()); } catch { return null; } };

/** The browser's « Google français »: the most natural, preferred on the web even if it is female; in English, « Google UK English Male ». */
const googleVoice = () => (getActiveLanguage() === "fr" ? /^google fran[cç]ais/i : /^google uk english male/i);

/** The voice chosen in the Settings, otherwise (web) « Google français », otherwise a male voice, otherwise the device's. */
export async function chosenPhoneVoice(): Promise<string | undefined> {
  const voices = await listPhoneVoices();
  const wanted = readVoiceChoice();
  return (voices.find((voice) => voice.name === wanted)
    ?? (ANDROID ? undefined : voices.find((voice) => googleVoice().test(voice.name)))
    ?? voices.find((voice) => MALE_VOICE.test(voice.name)))?.name;
}

export function choosePhoneVoice(name: string): void {
  try { localStorage.setItem(nativeVoiceKey(), name); }
 catch { /* choice lost at the next launch */ }
}

async function phoneVoiceIndex(): Promise<number | undefined> {
  const name = await chosenPhoneVoice();
  return (await listPhoneVoices()).find((voice) => voice.name === name)?.index;
}

/** Reads `text` (already passed through `speakableText`) with the system voice, sentence by sentence: `said` follows the sentence in progress. */
async function speakNatively(id: number, text: string): Promise<void> {
  const voice = await phoneVoiceIndex();
  if (id !== speaking) return;
  const utterances: string[][] = [[]];
  for (const clause of spokenClauses(text)) {
    utterances[utterances.length - 1].push(clause);
    if (/[.!?]\s*$/.test(clause.replace(/\|/g, ""))) utterances.push([]);
  }
  playing = true;
  wordAt = 0;
  if (ANDROID) listenToWords();
  let first = true;
  for (const clauses of utterances.filter((group) => group.length)) {
    if (id !== speaking) return;
    const joined = clauses.join("");
    said += bareWords(spokenSpelling(joined));
    naming = /(^|\s)[a-h]\|\s*[1-8]\|/.test(joined);
    listeners.forEach((listener) => listener());
    const started = first;
    first = false;
    if (started) {
      onStart?.();
      onStart = null;
    }
    try {
      await sayWithSystem(joined.replace(/\|\s*/g, " ").trim(), voice);
    } catch {
      // French voice absent from the device: the text is written without a voice.
      if (id === speaking) stopSpeaking();
      return;
    }
  }
  if (id !== speaking) return;
  playing = false;
  naming = false;
  finished = true;
  listeners.forEach((listener) => listener());
  if (tail !== null) sayTail();
}

/** Reads `text` after what Galahad is already saying, without cutting it off: a line that arrives after the engine's computation. */
export function speakAfter(text: string): void {
  tail = text;
  if (finished && !playing) sayTail();
}

export function stopSpeaking(): void {
  speaking += 1;
  tail = null;
  finished = false;
  playing = false;
  wordAt = 0;
  said = "";
  onStart = null;
  if (ANDROID) void TextToSpeech.stop().catch(() => undefined);
  else if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Screen locked or app left: Galahad goes quiet (on Android the phone's voice would otherwise keep going in the background). */
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopSpeaking();
  });
  window.addEventListener("pagehide", () => stopSpeaking());
}
