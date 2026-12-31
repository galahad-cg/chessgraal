// Move input audit of every board, with a finger or the mouse. Drag: the piece lifts, follows, lands, or goes back.
// Taps: the piece then the square plays the move, an illegal square does not. Exit code 1 when a board fails.
// Usage (vite already running): node .claude/skills/board-drag/audit.mjs [--port <default: port.mjs>] [--url https://chessgraal.pages.dev/] [--only phone|tablet|upright|desktop] [--how drag|tap] [--engine webkit] [--out <folder>]
// --engine webkit (the iPhone's engine) runs the taps only: a finger cannot be dragged there.
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { launchQuietBrowser } from "../run-chessgraal/quiet.mjs";
import { devPort } from "../run-chessgraal/port.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const require = createRequire(root + "/");
const playwright = require("playwright");
const { Chess } = require("chess.js");
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const url = arg("url", `http://localhost:${arg("port", String(devPort))}/`); // the live site after a deploy
const only = arg("only", "");
const engine = arg("engine", "chromium");
const wanted = engine === "chromium" ? arg("how", "") : "tap";
const out = resolve(arg("out", resolve(here, "out")));
mkdirSync(out, { recursive: true });
const pgn = readFileSync(resolve(root, ".claude/skills/run-chessgraal/legall.pgn"), "utf8");

const DESKTOP = { width: 1280, height: 900 };
const DEVICES = { phone: { width: 390, height: 844, touch: true }, tablet: { width: 1180, height: 820, touch: true }, upright: { width: 820, height: 1180, touch: true }, desktop: { ...DESKTOP, touch: false } };
const STEPS = 6;
const RUNS = Object.keys(DEVICES).flatMap((device) => ["drag", "tap"].map((how) => [device, how]))
  .filter(([device, how]) => (!only || only === device) && (!wanted || wanted === how));
let failures = 0;
// Sessions run side by side: each one carries its device and its way of moving, so that a line of the log says whose it is.
const current = new AsyncLocalStorage();
const tag = () => { const run = current.getStore(); return run ? `${run.device} ${run.how}` : ""; };
const fail = (where, message) => {
  const run = current.getStore();
  if (run) run.failed.push(`${where}: ${message}`);
  else { failures++; console.log(`  FAIL ${where}: ${message}`); }
};

// --- Reading the board on screen. Squares are found by what is visible, not by board id, so a wrong id cannot blind the audit.
const squarePoint = (page, square) => page.evaluate((name) => {
  const node = [...document.querySelectorAll(`[data-square="${name}"]`)].find((x) => !x.closest("[hidden]") && x.getBoundingClientRect().width > 0);
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width };
}, square);

const readBoard = (page) => page.evaluate(() => {
  const squares = [...document.querySelectorAll("[data-square]")].filter((x) => !x.closest("[hidden]") && x.getBoundingClientRect().width > 0);
  const pieces = {};
  let hidden = 0;
  for (const node of squares) {
    const piece = node.querySelector("[data-piece]");
    if (!piece) continue;
    pieces[node.dataset.square] = piece.getAttribute("data-piece");
    if (piece.style.opacity === "0" || piece.style.visibility === "hidden") hidden++;
  }
  const y = (name) => squares.find((x) => x.dataset.square === name)?.getBoundingClientRect().y ?? 0;
  return { pieces, hidden, bottom: y("a1") > y("a8") ? "w" : "b" };
});

/** The piece “in hand”: react-chessboard's drag overlay (a fixed, non-scrolling layer holding a piece). */
const readHand = (page, from) => page.evaluate((name) => {
  const layer = [...document.querySelectorAll('div[style*="position: fixed"]')].find((n) => n.style.touchAction === "none" && n.querySelector("[data-piece], svg, img"));
  const source = name && [...document.querySelectorAll(`[data-square="${name}"]`)].find((x) => !x.closest("[hidden]") && x.getBoundingClientRect().width > 0)?.querySelector("[data-piece]");
  const r = layer?.getBoundingClientRect();
  return { layer: r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null, sourceVisible: !!source && source.style.opacity !== "0" && source.style.visibility !== "hidden" };
}, from);

// --- Pointer: real touch events on the phone (CDP), the mouse on desktop.
async function pointerOf(page, touch) {
  if (!touch) return {
    down: async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); },
    move: (p) => page.mouse.move(p.x, p.y),
    up: () => page.mouse.up(),
  };
  if (engine !== "chromium") {
    let at;
    return { down: async (p) => { at = p; }, up: () => page.touchscreen.tap(at.x, at.y) };
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const send = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  return { down: (p) => send("touchStart", p), move: (p) => send("touchMove", p), up: () => send("touchEnd") };
}

/**
 * One drag. `source`: a square name, or a point (palette piece). `target`: a square name, or a point (outside the board).
 * Returns what was seen on the way; checks lift and follow, which are the same for every board.
 */
async function drag(ctx, label, source, target) {
  const { page, pointer } = ctx;
  await page.waitForTimeout(700);
  const from = typeof source === "string" ? await squarePoint(page, source) : source;
  const to = typeof target === "string" ? await squarePoint(page, target) : target;
  if (!from || !to) { fail(label, `square not on screen (${!from ? source : target})`); return null; }
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((n) => n.id).filter((id) => /-(board|square-a1)$/.test(id));
    return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  });
  if (duplicates.length) fail(label, `two boards share an id: ${duplicates.join(", ")}`);
  // A refused move slides back: a clone of the piece is appended to <body>.
  await page.evaluate(() => {
    window.__returned = false;
    window.__returnWatch?.disconnect();
    window.__returnWatch = new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.hasAttribute("data-piece")) window.__returned = true; });
    window.__returnWatch.observe(document.body, { childList: true });
  });
  await pointer.down(from);
  await page.waitForTimeout(60);
  // A first move past the activation distance (8 px) starts the drag; the samples that follow are all judged.
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const start = { x: from.x + ((to.x - from.x) * 12) / length, y: from.y + ((to.y - from.y) * 12) / length };
  await pointer.move(start);
  await page.waitForTimeout(150);
  const seen = [];
  for (let i = 1; i <= STEPS; i++) {
    const at = { x: start.x + ((to.x - start.x) * i) / STEPS, y: start.y + ((to.y - start.y) * i) / STEPS };
    await pointer.move(at);
    await page.waitForTimeout(110);
    seen.push({ at, ...(await readHand(page, typeof source === "string" ? source : null)) });
  }
  await page.screenshot({ path: `${out}/${ctx.device}-${label.replace(/[^a-z0-9]+/gi, "_")}.png` });
  await pointer.up();
  await page.waitForTimeout(80);
  // Read at once: a timed puzzle moves on to the next position within a moment.
  const soon = await readBoard(page);
  const returned = await page.evaluate(() => window.__returned);

  const held = seen;
  if (held.some((s) => !s.layer)) fail(label, "the piece does not lift (no piece in hand while dragging)");
  else {
    const [first] = held;
    const drift = Math.max(...held.map((s) => Math.hypot(s.layer.x - first.layer.x - (s.at.x - first.at.x), s.layer.y - first.layer.y - (s.at.y - first.at.y))));
    const last = held[held.length - 1];
    const gap = Math.hypot(last.layer.x - last.at.x, last.layer.y - last.at.y);
    const size = from.size ?? to.size ?? 48;
    if (drift > 6 || gap > size) fail(label, `the piece does not follow the pointer (off by ${Math.round(Math.max(drift, gap))} px)`);
    if (held.some((s) => s.sourceVisible)) fail(label, "the piece stays on its square while it is in hand");
  }
  await page.waitForTimeout(200);
  const after = await readBoard(page);
  const hand = await readHand(page, null);
  if (hand.layer) fail(label, "a piece stays in hand after release");
  return { soon, after, returned };
}

/** A tap (phone) or a click (desktop) on a square or a point. */
async function tap({ page, pointer }, target) {
  await page.waitForTimeout(500);
  const point = typeof target === "string" ? await squarePoint(page, target) : target;
  if (!point) throw new Error(`square not on screen (${target})`);
  await pointer.down(point);
  await page.waitForTimeout(60);
  await pointer.up();
}

/** The board once `done` holds, or after a second: a tapped move slides to its square, and may be taken back later. */
async function boardWhen(page, done) {
  let board;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(50);
    board = await readBoard(page);
    if (done(board.pieces)) break;
  }
  return board;
}

/**
 * Plays one legal move (drop or two taps), then reads where the piece is. `anyChange`: the position may be replaced at once (a timed puzzle
 * goes on to the next one after a wrong answer), so only “the drop was taken” is checked.
 */
async function lands(ctx, name, from, to, { anyChange = false } = {}) {
  const before = (await readBoard(ctx.page)).pieces;
  const piece = before[from];
  const label = `${name} ${ctx.how} ${from}-${to}`;
  const done = (pieces) => anyChange ? JSON.stringify(pieces) !== JSON.stringify(before) : pieces[to] === piece && pieces[from] !== piece;
  let board;
  if (ctx.how === "tap") {
    await tap(ctx, from);
    await tap(ctx, to);
    board = await boardWhen(ctx.page, done);
  } else board = (await drag(ctx, label, from, to))?.soon;
  if (!board) return;
  const { pieces } = board;
  if (!done(pieces)) fail(label, anyChange ? "the move did nothing" : `the move did not land (${from}=${pieces[from] ?? "empty"}, ${to}=${pieces[to] ?? "empty"})`);
}

/** An illegal square: a dropped piece slides back and stays visible, two taps play nothing. */
async function goesBack(ctx, name, from, to) {
  const piece = (await readBoard(ctx.page)).pieces[from];
  if (ctx.how === "tap") {
    await tap(ctx, from);
    await tap(ctx, to);
    await ctx.page.waitForTimeout(600);
    const { pieces } = await readBoard(ctx.page);
    if (pieces[from] !== piece || pieces[to]) fail(`${name} refused taps ${from}-${to}`, "an illegal square took the piece");
    return;
  }
  const result = await drag(ctx, `${name} refused ${from}-${to}`, from, to);
  if (!result) return;
  await ctx.page.waitForTimeout(500);
  const after = await readBoard(ctx.page);
  if (after.pieces[from] !== piece) fail(`${name} refused ${from}-${to}`, "the piece did not come back to its square");
  if (after.hidden) fail(`${name} refused ${from}-${to}`, "a piece is left invisible on the board");
  if (!result.returned) fail(`${name} refused ${from}-${to}`, "no slide back to the square (the return animation did not run)");
}

/** A legal and an illegal move read from the position on screen, for boards whose position is not known in advance. */
async function pickMoves(page) {
  const { pieces, bottom } = await readBoard(page);
  const chess = new Chess();
  chess.clear();
  for (const [square, piece] of Object.entries(pieces)) chess.put({ color: piece[0], type: piece[1].toLowerCase() }, square);
  const fen = chess.fen().split(" ");
  const live = new Chess([fen[0], bottom, "-", "-", "0", "1"].join(" "), { skipValidation: true });
  const moves = live.moves({ verbose: true }).filter((m) => !m.promotion && !/[kqec]/.test(m.flags));
  const move = moves[0];
  const reachable = new Set(live.moves({ verbose: true, square: move.from }).map((m) => m.to));
  const empty = [..."abcdefgh"].flatMap((f) => [3, 4, 5, 6].map((r) => f + r)).find((s) => !pieces[s] && !reachable.has(s));
  return { from: move.from, to: move.to, illegal: empty };
}

// --- Navigation.
const tryClick = async (page, locator) => { await locator.first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(700); };
const button = (page, name, exact) => page.getByRole("button", { name, exact });
const open = async (page, ...steps) => { for (const step of steps) await tryClick(page, step); };
// The workshop's own tab: the cards carry the same names (“Problèmes”), and pressing one starts a session.
const workshop = (page, name) => page.locator(".training-inspector").getByRole("tab", { name });

async function importGame(page) {
  await button(page, /^Importer( une partie| mes parties)?$/).first().click();
  await tryClick(page, button(page, "Coller un PGN"));
  await page.locator("textarea").fill(pgn);
  await button(page, "Analyser", true).click();
  await button(page, /Commencer la revue|Démarrer/).or(page.getByRole("checkbox", { name: /Masquer les coups/ })).first().waitFor({ timeout: 120000 });
  await button(page, "Réglages").first().click();
  await page.locator("summary", { hasText: "Général" }).click();
  await page.getByLabel("Pseudo du joueur suivi").fill("Adv");
  await page.getByLabel("Pseudo du joueur suivi").blur();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
}

/** An exercise opens with questions that block dragging: answer them (at desktop size, arrows are drawn by right drag). */
async function answerQuestions(page) {
  for (let i = 0; i < 5; i++) {
    const answer = page.locator(".exercise-actions button").filter({ hasText: /^[?]$/ });
    const confirm = button(page, "Valider", true);
    if (await answer.count()) await tryClick(page, answer);
    else if (await confirm.count()) {
      await page.mouse.move(...Object.values(await squarePoint(page, "d6")).slice(0, 2));
      await page.mouse.down({ button: "right" });
      await page.mouse.move(...Object.values(await squarePoint(page, "e5")).slice(0, 2), { steps: 8 });
      await page.mouse.up({ button: "right" });
      await tryClick(page, confirm);
    } else return;
    await page.waitForTimeout(1800);
  }
}

async function session(browser, state, run) {
  const { device, how } = current.getStore();
  const { width, height, touch } = DEVICES[device];
  const page = await browser.newPage({ viewport: DESKTOP, hasTouch: touch, storageState: state });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => fail(device, `page error: ${e.message}`));
  await page.addInitScript(() => localStorage.setItem("chessgraal-language-v1", "fr"));
  await page.goto(url);
  await page.waitForTimeout(1500);
  // The import flow only exists at desktop size: set up there, then switch to the device.
  const toDevice = async () => {
    await page.setViewportSize({ width, height });
    const pointer = await pointerOf(page, touch);
    await page.waitForTimeout(800);
    return { page, pointer, device, how };
  };
  try {
    await run(page, toDevice);
  } catch (error) {
    await page.screenshot({ path: `${out}/${device}-${how}-not-reached.png` });
    fail(device, `screen not reached, update the steps (${error.message.split("\n")[0]}); see ${device}-${how}-not-reached.png`);
  }
  await page.context().close();
}

const step = async (name, run) => {
  const before = Date.now();
  try { await run(); } catch (error) { fail(name, `not reached: ${error.message.split("\n")[0]}`); }
  console.log(`- [${tag()}] ${name}, ${Math.round((Date.now() - before) / 1000)} s`);
};

// Order matters in the first one: the training screen stays mounted (hidden) once visited, so a trap session is opened first and
// Position and Review are then tested with another board hidden in the page.
const SESSIONS = [
  { needsGame: true, run: async (page, toDevice) => {
    const ctx = await toDevice();
    await step("trap practice", async () => {
      await open(page, button(page, "Entraînement"), workshop(page, "Pièges"));
      await page.locator("text=Mat du berger").first().locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: /Jouer/ }).click();
      await goesBack(ctx, "trap", "e2", "e5");
      await lands(ctx, "trap", "e2", "e4");
    });
    await step("position, exploration", async () => {
      await open(page, button(page, "Position", true), page.getByRole("tab", { name: "Exploration" }));
      await page.waitForTimeout(2000);
      await goesBack(ctx, "position", "e2", "e5");
      await lands(ctx, "position", "e2", "e4");
    });
    await step("position, edit", async () => {
      await open(page, page.getByRole("tab", { name: "Édition" }));
      const palette = page.locator('.position-palette button[aria-pressed] >> visible=true');
      const queen = await palette.nth(1).boundingBox();
      const piece = await palette.nth(1).evaluate((node) => node.querySelector("[data-piece]")?.getAttribute("data-piece") ?? "");
      const onPalette = { x: queen.x + queen.width / 2, y: queen.y + queen.height / 2 };
      if (ctx.how === "tap") {
        // Editing has no moves by taps: the palette piece is tapped, then the square it goes on.
        await tap(ctx, onPalette);
        await tap(ctx, "d4");
        const { pieces } = await boardWhen(page, (board) => !!board.d4);
        if (!pieces.d4 || (piece && pieces.d4 !== piece)) fail("position-edit palette taps", "the palette piece was not placed on d4");
        return;
      }
      await lands(ctx, "position-edit", "d2", "d5");
      const placed = await drag(ctx, "position-edit palette", onPalette, "d4");
      if (placed && (!placed.after.pieces.d4 || (piece && placed.after.pieces.d4 !== piece))) fail("position-edit palette", `the palette piece was not placed on d4`);
      const removed = await drag(ctx, "position-edit off board", "d4", { x: 8, y: 8 });
      if (removed?.after.pieces.d4) fail("position-edit off board", "dropping outside the board did not remove the piece");
    });
    await step("review", async () => {
      await open(page, button(page, "Parties"), page.getByText(/1 janv/), button(page, "Commencer la revue"), button(page, /^Démarrer$/));
      await page.waitForTimeout(1500);
      await goesBack(ctx, "review", "e2", "e5");
      await lands(ctx, "review", "e2", "e4");
    });
  } },

  { needsGame: true, run: async (page, toDevice) => {
    await step("exercise", async () => {
      await open(page, button(page, "Entraînement"), button(page, /^Mes erreurs/));
      await page.waitForTimeout(2500);
      await answerQuestions(page);
      const ctx = await toDevice();
      const move = await pickMoves(page);
      await goesBack(ctx, "exercise", move.from, move.illegal);
      await lands(ctx, "exercise", move.from, move.to);
    });
  } },

  { needsGame: false, run: async (page, toDevice) => {
    const ctx = await toDevice();
    await step("opening", async () => {
      // The first row opens its opening page; as White, that family takes 1.e4 as theory.
      await open(page, button(page, "Entraînement"), workshop(page, "Ouvertures"), button(page, /^Jouer · /), button(page, "Blancs", true).or(page.getByRole("radio", { name: "Blancs" })), button(page, "Jouer", true));
      await page.waitForTimeout(2500);
      const move = await pickMoves(page);
      await goesBack(ctx, "opening", move.from, move.illegal);
      await lands(ctx, "opening", "e2", "e4");
    });
  } },

  { needsGame: false, run: async (page, toDevice) => {
    const ctx = await toDevice();
    await step("my training", async () => {
      // The only favourite is the scholar's mate, so the first moves are known: the series has it set (White, 1.e4) or avoided (Black, 1...e5).
      await open(page, button(page, "Entraînement"), workshop(page, "Pièges"), button(page, "Ajouter à mes favoris : Mat du berger"),
        // The card shows as soon as the star is given: in the panel on a phone, in the centre of a large screen.
        page.locator(".play-card >> visible=true", { hasText: "Mes favoris" }));
      await page.waitForTimeout(1500);
      const [from, to, illegal] = (await readBoard(page)).bottom === "w" ? ["e2", "e4", "e5"] : ["e7", "e5", "d5"];
      await goesBack(ctx, "my-training", from, illegal);
      await lands(ctx, "my-training", from, to);
    });
  } },

  { needsGame: false, run: async (page, toDevice) => {
    const ctx = await toDevice();
    await step("timed puzzle", async () => {
      await open(page, button(page, "Entraînement"), workshop(page, "Problèmes"), button(page, /Contre la montre/), button(page, "Remplacer"));
      await page.waitForTimeout(3000);
      const move = await pickMoves(page);
      await goesBack(ctx, "puzzle", move.from, move.illegal);
      await lands(ctx, "puzzle", move.from, move.to, { anyChange: true });
    });
  } },
];

const browser = await launchQuietBrowser(playwright[engine]);
// The game is imported and analysed once, then handed to every session that needs it.
const setup = await browser.newPage({ viewport: DESKTOP });
setup.setDefaultTimeout(15000);
await setup.addInitScript(() => localStorage.setItem("chessgraal-language-v1", "fr"));
await setup.goto(url);
await setup.waitForTimeout(1500);
await importGame(setup);
const withGame = await setup.context().storageState({ indexedDB: true });
await setup.context().close();

const again = [];
const jobs = RUNS.flatMap(([device, how]) => SESSIONS.map((one) => ({ device, how, ...one })));
await Promise.all(Array.from({ length: Number(arg("jobs", "6")) }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { device, how, needsGame, run } = job;
    const attempt = async () => {
      const failed = [];
      await current.run({ device, how, failed }, () => session(browser, needsGame ? withGame : undefined, run));
      return failed;
    };
    const failed = await attempt();
    if (failed.length) again.push({ device, how, attempt, failed });
  }
}));
// A busy machine can make a drag miss: what failed is played again on its own, and counts when it fails there too.
for (const { device, how, attempt, failed } of again) {
  const second = await attempt();
  if (second.length) { failures += second.length; for (const line of second) console.log(`  FAIL [${device} ${how}] ${line}`); }
  else console.log(`  passed alone, failed among the others: [${device} ${how}] ${failed.join(" | ")}`);
}
await browser.close();
console.log(failures ? `\n${failures} failure(s). Screenshots taken during each drag: ${out}` : "\nEvery board passes.");
process.exit(failures ? 1 : 0);
