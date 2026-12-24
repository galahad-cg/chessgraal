import { writeFileSync } from "node:fs";
import { Chess, type Square } from "chess.js";
import puzzles from "../data/puzzles.json";
import { setActiveLanguage } from "../i18n";
import { exerciseQuestion, motifHint, pieceHint, solutionExplanation, solutionThemes, variationHint, explainRejectedMove, opponentTurnFen } from "../lib/hints";
import { signalQuestion } from "../lib/tacticSignals";
import { exerciseThemes, type TacticThemeId } from "../lib/tacticThemes";
import type { ReviewMove } from "../lib/types";

/**
 * Batch audit of what Galahad says on exercises (ignored by default): every Lichess puzzle of the bundled pool is turned into
 * an exercise and run through the questions and hints; each text is linted and checked against the board and the puzzle's theme.
 * PowerShell : $env:CHESSGRAAL_AUDIT="1"; npx vitest run src/__tests__/exerciseAudit.test.ts
 * Report: CHESSGRAAL_AUDIT_OUT (default exercise-audit.md).
 */
const enabled = Boolean(process.env.CHESSGRAAL_AUDIT);

type Puzzle = [string, string, string, number, TacticThemeId];

/** Deterministic random, so that two runs give the same report. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MATE_THEMES = new Set(["mate", "back-rank", "smothered", "double-check"]);
const PIECES_FR: Record<string, string> = { p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi" };
const SHORT = new Set(["pour", "dans", "avec", "plus", "elle", "cette", "comme", "aussi", "their", "your", "with", "that", "this", "there", "the", "fois", "deux", "trois", "quatre", "times", "twice"]);

function lint(text: string): string[] {
  const problems: string[] = [];
  if (/[\u00ab\u00bb\u2013\u2014]/.test(text)) problems.push("guillemets ou tiret long");
  if (/\b(undefined|null|NaN|\[object)/.test(text)) problems.push("valeur brute");
  if (/ {2}|\s[.,]|\.\.|[^\s\d][:;?!]|\s:\S/.test(text.replace(/\.\.\.|…/g, ""))) problems.push("espace ou ponctuation");
  if (/\d,\d/.test(text)) problems.push("virgule décimale");
  if (/\b([\p{L}’']{2,})\s+\1\b/iu.test(text)) problems.push("mot doublé");
  const sentences = text.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim().toLowerCase()).filter(Boolean);
  if (new Set(sentences).size < sentences.length) problems.push("phrase répétée");
  // The same long word twice within a few words reads as a stutter (“dame. Son pion fait dame”).
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    if (word.length < 4 || SHORT.has(word)) continue;
    if (words.slice(index + 1, index + 6).includes(word)) { problems.push(`répétition proche : ${word}`); break; }
  }
  return problems;
}

function toMove(fen: string, uci: string[], theme: TacticThemeId): ReviewMove | null {
  const chess = new Chess(fen);
  let setup;
  try { setup = chess.move({ from: uci[0].slice(0, 2), to: uci[0].slice(2, 4), promotion: uci[0][4] }); } catch { return null; }
  const fenBefore = chess.fen();
  const bestUci = uci[1];
  // The mistake: any legal move other than the solution.
  const wrong = chess.moves({ verbose: true }).find((move) => `${move.from}${move.to}${move.promotion ?? ""}` !== bestUci);
  if (!wrong) return null;
  chess.move(wrong);
  const mate = MATE_THEMES.has(theme) ? Math.ceil((uci.length - 1) / 2) : null;
  return {
    ply: 30, moveNumber: 15, color: fenBefore.split(" ")[1] as "w" | "b", san: wrong.san, uci: `${wrong.from}${wrong.to}${wrong.promotion ?? ""}`,
    fenBefore, fenAfter: chess.fen(), evalBefore: mate ? 10000 : 400, evalBeforeMate: mate, evalAfterForMover: 0, evalAfterMate: null,
    bestUci, pv: uci.slice(1), classification: "blunder",
    ...(setup.captured ? { exchangeSquare: setup.to } : {}),
  } as unknown as ReviewMove;
}

it.skipIf(!enabled)("audit des textes d’exercice sur le lot de puzzles", { timeout: 600000 }, () => {
  setActiveLanguage("fr");
  const issues = new Map<string, string[]>();
  const add = (check: string, line: string) => { const list = issues.get(check) ?? []; list.push(line); issues.set(check, list); };
  const signalTable = new Map<string, Map<string, number>>();
  const themeFound = new Map<string, [number, number]>();
  const asked = { signal: 0, threat: 0 };
  let total = 0;

  for (const [id, fen, line, , theme] of puzzles as Puzzle[]) {
    const uci = line.split(" ");
    const move = toMove(fen, uci, theme);
    if (!move) { add("puzzle illisible", id); continue; }
    total++;
    const { fenBefore, bestUci, pv } = move as ReviewMove & { bestUci: string; pv: string[] };
    const board = new Chess(fenBefore);
    const tag = `${id} [${theme}] ${fenBefore} · ${bestUci}`;
    const texts: [string, string | null | undefined][] = [];

    // Signal question.
    const signal = signalQuestion(move, seeded(1));
    const row = signalTable.get(theme) ?? new Map<string, number>();
    row.set(signal ? (signal.theme ?? "aucun signal") : "-", (row.get(signal ? (signal.theme ?? "aucun signal") : "-") ?? 0) + 1);
    signalTable.set(theme, row);
    if (signal) {
      asked.signal++;
      if (!signal.theme) add("signal : “aucun signal” sur un puzzle gagnant", tag);
      const own = signal.squares.filter((square) => board.get(square as Square)?.color === board.turn());
      if (own.length) add("signal : marque une pièce du joueur", `${tag} · ${own.join(" ")}`);
      if (signal.theme && !signal.squares.length) add("signal : rien à montrer", tag);
      if (signal.squares.includes(bestUci.slice(2, 4) as Square) && !board.get(bestUci.slice(2, 4) as Square)) add("signal : marque la case d’arrivée de la solution", tag);
      if (signal.choices.filter((choice) => choice.correct).length !== 1) add("signal : pas exactement une bonne réponse", tag);
      texts.push(["signal confirmé", signal.confirmed], ["signal révélé", signal.revealed], ...signal.choices.map((choice) => ["signal choix", choice.text] as [string, string]));
    }

    // Threat question: the claimed threat must be a legal move of the opponent, and the confirmation must name it.
    const threat = exerciseQuestion(fenBefore, seeded(2));
    if (threat) {
      asked.threat++;
      if (threat.choices.length !== 4 || threat.choices.filter((choice) => choice.correct).length !== 1) add("menace : réponses mal formées", tag);
      if ("uci" in threat.reveal) {
        const turn = new Chess(opponentTurnFen(fenBefore));
        const shown = turn.moves({ verbose: true }).filter((item) => `${item.from}${item.to}` === (threat.reveal as { uci: string }).uci.slice(0, 4));
        // A promotion has one arrow for four moves: the one the text names.
        const legal = shown.find((item) => threat.revealed.includes(item.san)) ?? shown[0];
        if (!legal) add("menace : coup montré illégal", `${tag} · ${threat.reveal.uci}`);
        else if (!threat.revealed.includes(legal.san)) add("menace : le texte ne nomme pas le coup montré", `${tag} · ${legal.san} · ${threat.revealed}`);
        if (threat.kind === "mate" && legal && !legal.san.endsWith("#")) add("menace : mat annoncé sans mat", tag);
        if (threat.kind === "capture" && legal && !legal.captured) add("menace : prise annoncée sans prise", tag);
      }
      texts.push(["menace révélée", threat.revealed], ["menace confirmée", threat.confirmed], ...threat.choices.flatMap((choice) => [["menace choix", choice.text], ["menace choix révélé", choice.revealed]] as [string, string | undefined][]));
    }

    // Hints: the piece named is the one the solution moves.
    const piece = pieceHint(fenBefore, bestUci);
    const moved = board.get(bestUci.slice(0, 2) as Square);
    if (!piece) add("indice pièce : absent", tag);
    else if (moved && !piece.includes(`${PIECES_FR[moved.type]} ${bestUci.slice(0, 2)}`)) add("indice pièce : mauvaise pièce", `${tag} · ${piece}`);
    const motif = motifHint(fenBefore, bestUci, pv);
    texts.push(["indice pièce", piece], ["indice motif", motif], ["ligne", variationHint(fenBefore, pv)], ["solution", solutionExplanation(fenBefore, bestUci, pv, false, move.exchangeSquare ?? null)]);

    // Theme coverage: does Chessgraal see the puzzle's own theme?
    const found = new Set([...solutionThemes(fenBefore, bestUci, pv, move.exchangeSquare ?? null), ...exerciseThemes(move)]);
    const [hit, seen] = themeFound.get(theme) ?? [0, 0];
    // Lichess has no overloading theme: an overloaded defender is one of its deflections.
    const seesTheme = found.has(theme) || (theme === "deflection" && found.has("overload"));
    themeFound.set(theme, [hit + (seesTheme ? 1 : 0), seen + 1]);
    if (signal?.theme && signal.theme !== theme && !found.has(signal.theme)) add("signal : thème ni Lichess ni détecté", `${tag} · ${signal.theme}`);

    // A rejected move (the wrong move of the exercise).
    texts.push(["coup refusé", explainRejectedMove({ fenBefore, fenAfter: move.fenAfter, color: move.color })]);

    // “ton cavalier e5” is the player’s knight on e5, “son cavalier e5” the opponent’s: before the solution or along its line (“après Ba6, son cavalier b5…”).
    const boards = [board, new Chess(move.fenAfter), ...pv.map((_, index) => { const chess = new Chess(fenBefore); for (const step of pv.slice(0, index + 1)) chess.move({ from: step.slice(0, 2), to: step.slice(2, 4), promotion: step[4] }); return chess; })];
    for (const [where, text] of texts) {
      if (!text) continue;
      for (const [, owner, name, square] of text.matchAll(/\b(ton|ta|son|sa) (pion|cavalier|fou|tour|dame|roi) ([a-h][1-8])\b/giu)) {
        const color = /^t/i.test(owner) ? board.turn() : board.turn() === "w" ? "b" : "w";
        if (!boards.some((chess) => { const piece = chess.get(square as Square); return piece?.color === color && PIECES_FR[piece.type] === name; })) add("texte : pièce ou possessif faux", `${tag} · ${where} : ${owner} ${name} ${square} · ${text}`);
      }
      for (const problem of lint(text)) add(`texte : ${problem}`, `${tag} · ${where} : ${text}`);
    }
  }

  const families = [...new Set([...signalTable.values()].flatMap((row) => [...row.keys()]))].sort();
  const report = [
    `# Audit des exercices (${total} puzzles)`,
    "",
    `Question du signal posée : ${asked.signal}. Question de la menace posée : ${asked.threat}.`,
    "",
    "## Problèmes",
    ...[...issues.entries()].sort((first, second) => second[1].length - first[1].length).map(([check, lines]) => `### ${check} (${lines.length})\n${lines.slice(0, 12).map((item) => `- ${item}`).join("\n")}`),
    "",
    "## Thème Lichess vu par Chessgraal",
    ...[...themeFound.entries()].map(([theme, [hit, seen]]) => `- ${theme} : ${hit}/${seen} (${Math.round((100 * hit) / seen)} %)`),
    "",
    "## Signal annoncé selon le thème Lichess",
    `| Lichess | ${families.join(" | ")} |`,
    `|---|${families.map(() => "---").join("|")}|`,
    ...[...signalTable.entries()].map(([theme, row]) => `| ${theme} | ${families.map((family) => row.get(family) ?? "").join(" | ")} |`),
  ].join("\n");
  writeFileSync(process.env.CHESSGRAAL_AUDIT_OUT ?? "exercise-audit.md", `${report}\n`);
});
