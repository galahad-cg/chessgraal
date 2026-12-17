// Drives Chessgraal: imports a PGN, analyses it, opens training, plays a move and takes screenshots.
// Usage: [PW_DIR=<folder with playwright>] node driver.mjs [--url <default: port.mjs>] [--play d6e5] [--out folder]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchQuietBrowser } from "./quiet.mjs";
import { devPort } from "./port.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.env.PW_DIR ?? process.cwd(), "/"))("playwright");
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const url = arg("url", `http://localhost:${devPort}/`);
const play = arg("play", "d6e5"); // move to play, squares "d6e5"; "" to play nothing
const pgn = arg("pgn", "legall.pgn");
const player = arg("player", "Adv");
const out = arg("out", join(here, "shots"));
mkdirSync(out, { recursive: true });

const browser = await launchQuietBrowser(chromium);
const page = await browser.newPage(process.argv.includes("--mobile") ? { viewport: { width: Number(arg("size", "390x844").split("x")[0]), height: Number(arg("size", "390x844").split("x")[1]) }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } });
page.on("pageerror", (e) => console.log("ERREUR PAGE", e.message));
// The interface is in English by default (choice screen on first launch): the driver looks for French labels.
await page.addInitScript((lang) => localStorage.setItem("chessgraal-language-v1", lang), arg("lang", "fr"));
// --seed N: replaces Math.random with a seeded generator (mulberry32) so that the random order of exercises, hints and questions repeats from one run to the next.
if (arg("seed", "")) await page.addInitScript((seed) => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, Number(arg("seed", "0")));
await page.goto(url);
await page.waitForTimeout(1500);

// Import + Stockfish analysis (depth 15, ~2.5–4 s for 78 half-moves; duration displayed)
// --pgn accepts several files separated by commas (imported and analysed one after the other)
for (const file of pgn.split(",")) {
  if (file !== pgn.split(",")[0]) await page.getByRole("button", { name: "Parties" }).first().click();
  await page.getByRole("button", { name: /^Importer( une partie| mes parties)?$/ }).first().click();
  await page.getByRole("button", { name: "Coller un PGN" }).click({ timeout: 3000 }).catch(() => {}); // the paste field is behind this button
  await page.locator("textarea").fill(readFileSync(join(here, file), "utf8"));
  const analysisStart = Date.now();
  await page.getByRole("button", { name: "Analyser", exact: true }).click();
  await page.getByRole("button", { name: /Commencer la revue/ }).or(page.getByRole("checkbox", { name: /Masquer les coups/ })).first().waitFor({ timeout: Number(arg("timeout", 120000)) });
  console.log(`Analyse ${file} : ${((Date.now() - analysisStart) / 1000).toFixed(1)} s`);
}

if (process.argv.includes("--review")) {
  const startReview = page.getByRole("button", { name: "Commencer la revue" });
  if (await startReview.count()) await startReview.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, "bilan.png") });
  await page.getByText("Résumé", { exact: true }).first().click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(out, "resume.png"), clip: { x: 800, y: 0, width: 480, height: 900 } });
}

// Training: “Adv” is the player who makes the mistakes
// The followed nickname is set in the Settings (overlay closed with Escape)
await page.getByRole("button", { name: "Réglages" }).first().click();
await page.locator("summary", { hasText: "Général" }).click();
await page.getByLabel("Pseudo du joueur suivi").fill(player);
await page.getByLabel("Pseudo du joueur suivi").blur();
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Entraînement" }).first().click();
await page.waitForTimeout(2500);
await page.screenshot({ path: join(out, "accueil.png") });
if (process.argv.includes("--rush")) { // Home: “Chrono” starts the time trial on the board
  await page.getByRole("button", { name: "Contre la montre" }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, "chrono.png") });
  await browser.close(); process.exit(0);
}
await page.getByRole("button", { name: /^Mes erreurs ·/ }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: join(out, "exercice.png") });
if (process.argv.includes("--sleep")) { // 5 clicks on the avatar: Galahad falls asleep (dodo.png), then we leave
  await page.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector(".coach-avatar").click(); });
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(i ? 700 : 5000); await page.screenshot({ path: join(out, "dodo" + i + ".png"), clip: { x: 790, y: 30, width: 120, height: 110 } }); }
  await browser.close(); process.exit(0);
}

// Preliminary questions: step 1 “Choisis une réponse” (A, B, C or “?”), then step 2 “Trace les flèches” (right-drag, then “Valider”). Hints and the board unlock after them.
// The driver answers “?” and draws one arrow so that the rest of the flow works; --trace / --validate / --answer below take over when given (--no-prelude: leave the exercise untouched).
const squareCentre = async (sq) => { const b = await page.locator(`[data-square="${sq}"]`).boundingBox(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const drawArrow = async (from, to) => {
  const a = await squareCentre(from), z = await squareCentre(to);
  await page.mouse.move(a.x, a.y); await page.mouse.down({ button: "right" }); await page.mouse.move(z.x, z.y, { steps: 5 }); await page.mouse.up({ button: "right" });
  await page.waitForTimeout(300);
};
if (!process.argv.includes("--no-prelude")) {
  const unknown = page.locator(".exercise-actions button").filter({ hasText: "?" });
  if (await unknown.count()) { await unknown.click(); await page.waitForTimeout(1500); }
  if (!arg("trace", "") && !process.argv.includes("--validate")) {
    const validate = page.getByRole("button", { name: /^Valider/ });
    // The arrow must be a legal move of the side to move (else “Valider” stays disabled): the --play move when given, d6e5 (legall.pgn) otherwise.
    if (await validate.count()) { await drawArrow(...(play ? [play.slice(0, 2), play.slice(2, 4)] : ["d6", "e5"])); await validate.click(); await page.waitForTimeout(2500); }
  }
}
// --no-hints: no hint (hint 2 names the theme and removes “Pourquoi ça marche ?”)
for (let i = 1; i <= (process.argv.includes("--no-hints") ? 0 : 2); i++) { // the 3rd click on “Indice” gives the solution (see --solution)
  await page.getByRole("button", { name: /Indice/ }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, `indice${i}.png`), clip: { x: 790, y: 150, width: 490, height: 750 } });
}

if (process.argv.includes("--stats")) {
  await page.getByRole("tab", { name: "Bilan" }).click();
  await page.getByText("Ouvertures et finales", { exact: true }).click(); // section collapsed by default
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, "progression.png"), clip: { x: 790, y: 0, width: 490, height: 900 } });
  console.log((await page.locator(".opening-stats").innerText()).split(/\r?\n/).filter(Boolean).join(" | "));
}

if (process.argv.includes("--solution")) {
  await page.getByRole("button", { name: /Indice/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, "solution.png"), clip: { x: 790, y: 150, width: 490, height: 750 } });
  console.log((await page.locator("aside, main").last().innerText()).split("\n").filter(Boolean).slice(-12).join("\n"));
}

// --resize 390x844: shrinks the window once the exercise is open (desktop flow, narrow layout: the mobile flow's selectors differ).
if (arg("resize", "")) { const [w, h] = arg("resize", "").split("x").map(Number); await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(800); }
// --pre B: answers (key press) the question asked before playing, e.g. “Vois-tu un signal tactique ?”.
if (arg("pre", "")) { await page.keyboard.press(arg("pre", "").toLowerCase()); await page.waitForTimeout(1500); }
// Flipped board (Black at the bottom): files h→a from left to right, ranks 1→8 from top to bottom. The board rectangle is read from the page (it depends on the window size).
const white = process.argv.includes("--white"); // the player being worked on has White: board not flipped
const geo = await page.evaluate(() => {
  const r = [...document.querySelectorAll("[data-square]")].map((e) => e.getBoundingClientRect());
  const x = Math.min(...r.map((b) => b.x)), y = Math.min(...r.map((b) => b.y));
  return { x, y, s: (Math.max(...r.map((b) => b.right)) - x) / 8 };
});
const at = (sq) => {
  const file = sq.charCodeAt(0) - 97, rank = Number(sq[1]) - 1;
  return { x: geo.x + ((white ? file : 7 - file) + 0.5) * geo.s, y: geo.y + ((white ? 7 - rank : rank) + 0.5) * geo.s };
};
if (play) {
  const from = at(play.slice(0, 2));
  const to = at(play.slice(2, 4));
  await page.mouse.click(from.x, from.y);
  await page.waitForTimeout(300);
  await page.mouse.click(to.x, to.y);
  await page.waitForTimeout(7500);
  await page.screenshot({ path: join(out, "apres-coup.png") });
}
// --answer C: answers the multiple-choice question displayed (keyboard key), captures reponse.png and reads the coach's bubble.
if (arg("answer", "")) {
  await page.screenshot({ path: join(out, "question.png") });
  await page.keyboard.press(arg("answer", "").toLowerCase());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, "reponse.png") });
  console.log((await page.getByRole("log").innerText()).split("\n").filter(Boolean).slice(-6).join("\n"));
}
// --trace d1f3,g8f6: draws these arrows (right-button drag) for the “Trace les flèches” step.
if (arg("trace", "")) await page.waitForTimeout(1500); // the arrows are ignored while the previous step's feedback is still showing
for (const uci of arg("trace", "").split(",").filter(Boolean)) {
  const from = at(uci.slice(0, 2)), to = at(uci.slice(2, 4));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(300);
}
if (arg("trace", "")) await page.screenshot({ path: join(out, "trace.png") });
// --validate: clicks “Valider” (“tes échecs et tes prises” step) then captures valide.png: often “Pourquoi ça marche ?”.
if (process.argv.includes("--validate")) {
  await page.getByRole("button", { name: /^Valider/ }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(out, "valide.png") });
}
// --then d1f3: plays this move after the steps above (step 3 “Joue le coup”); captures apres-then.png (often the theme question “Pourquoi ça marche ?”).
if (arg("then", "")) {
  const m = arg("then", "");
  const from = at(m.slice(0, 2)), to = at(m.slice(2, 4));
  await page.mouse.click(from.x, from.y);
  await page.waitForTimeout(300);
  await page.mouse.click(to.x, to.y);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(out, "apres-then.png") });
}
// --line 2: opens the line (recommended or refutation), advances by N half-moves (→), captures ligne.png and reads the bubble.
if (arg("line", "")) {
  // The exercise order is random: when this exercise has no line to open yet, say so instead of hanging for 30 s.
  const lineButton = page.getByRole("button", { name: /^Voir la ligne/ }).first();
  if (!(await lineButton.waitFor({ timeout: 5000 }).then(() => true, () => false))) { console.log("--line: no “Voir la ligne” button in this exercise (random order): run the driver again. Buttons: " + (await page.locator("button:visible").allInnerTexts()).filter(Boolean).join(" | ")); await browser.close(); process.exit(1); }
  await lineButton.click();
  await page.waitForTimeout(800);
  for (let i = 0; i < Number(arg("line", "0")); i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(700); }
  await page.screenshot({ path: join(out, "ligne.png") });
  console.log((await page.getByRole("log").innerText()).split("\n").filter(Boolean).slice(-4).join("\n"));
}
// --continue: “Continuer la partie” (exploration mode), to check the “Revenir à l'exercice” row + arrows
if (process.argv.includes("--continue")) {
  await page.getByRole("button", { name: /^Continuer/ }).first().click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, "exploration.png") });
}
if (arg("eval", "")) console.log(JSON.stringify(await page.evaluate(arg("eval", ""))));
console.log((await page.locator("button").allInnerTexts()).filter(Boolean).join(" | "));
await browser.close();
