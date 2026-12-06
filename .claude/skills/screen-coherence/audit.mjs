// Cross-screen alignment audit: measures the same anchors on Review, Position and Exercise, at desktop and phone size,
// and prints every anchor that moves from one screen to another. Usage (vite already running):
//   node .claude/skills/screen-coherence/audit.mjs [--port 5199] [--out <folder>] [--only desktop|mobile|short] [--extra name=css,name2=css2]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const { chromium } = createRequire(root + "/")("playwright");
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const port = arg("port", "5199");
const out = resolve(arg("out", resolve(root, ".claude/skills/screen-coherence/out")));
const only = arg("only", "");
mkdirSync(out, { recursive: true });
const pgn = readFileSync(resolve(root, ".claude/skills/run-chessgraal/legall.pgn"), "utf8");

// Elements that exist on several screens and must not jump. Add more with --extra name=css.
const ANCHORS = {
  board: ".review-live-board",
  avatar: ".coach-avatar",
  bubble: ".coach-bubble",
  evalBar: ".review-eval-bar",
  sessionCount: ".inspector-session",
  inspector: ".review-live-inspector, .training-inspector",
  tabs: ".inspector-tabs, [role=tablist]",
};
for (const pair of arg("extra", "").split(",").filter(Boolean)) { const [k, ...v] = pair.split("="); ANCHORS[k] = v.join("="); }

// "short" = a real phone once the system bars are taken off (411x782): the board is slightly narrower than the screen there, which is where Review/Position and the workshops used to drift apart.
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, mobile: { width: 393, height: 852 }, short: { width: 411, height: 782 } };

async function run(label, viewport) {
  const browser = await chromium.launch({ args: ["--hide-scrollbars"] });
  const page = await browser.newPage({ viewport: VIEWPORTS.desktop });
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.addInitScript(() => localStorage.setItem("chessgraal-language-v1", "fr"));
  await page.goto(`http://localhost:${port}/`);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /^Importer( une partie| mes parties)?$/ }).first().click();
  await page.getByRole("button", { name: "Coller un PGN" }).click({ timeout: 3000 }).catch(() => {});
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Analyser", exact: true }).click();
  await page.getByRole("button", { name: /Commencer la revue|Masquer les coups/ }).first().waitFor({ timeout: 120000 });
  await page.getByRole("button", { name: "Réglages" }).first().click();
  await page.getByLabel("Pseudo du joueur suivi").fill("Adv");
  await page.getByLabel("Pseudo du joueur suivi").blur();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  // The import flow only exists at desktop size: set up there, then resize.
  // Overlay scrollbars like a real phone / the user's screenshots: a classic gutter would fake a 15 px offset.
  await page.addStyleTag({ content: "*::-webkit-scrollbar{width:0!important;height:0!important}" });
  await page.setViewportSize(viewport);
  await page.waitForTimeout(800);

  const results = {};
  const measure = async (screen) => {
    await page.waitForTimeout(1500);
    results[screen] = await page.evaluate((anchors) => {
      const visible = (s) => [...document.querySelectorAll(s)].find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
      const rects = {};
      for (const [name, css] of Object.entries(anchors)) {
        const e = visible(css);
        if (!e) { rects[name] = null; continue; }
        const b = e.getBoundingClientRect();
        rects[name] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right), b: Math.round(b.bottom) };
      }
      return { rects, overflowX: document.documentElement.scrollWidth - window.innerWidth, inner: [window.innerWidth, window.innerHeight] };
    }, ANCHORS);
    await page.screenshot({ path: `${out}/${label}-${screen}.png` });
  };

  await page.getByRole("button", { name: "Parties" }).first().click();
  await page.waitForTimeout(800);
  const start = page.getByRole("button", { name: "Commencer la revue" });
  if (await start.count()) await start.click();
  await page.getByRole("button", { name: /Démarrer/ }).click({ timeout: 3000 }).catch(() => {});
  await measure("review");
  await page.getByRole("button", { name: "Position", exact: true }).first().click();
  await measure("position");
  await page.getByRole("button", { name: "Entraînement" }).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /^Mes erreurs ·/ }).click();
  await measure("exercise");

  // Workshops: a trap session and a timed puzzle run (they live in the Training panel, not in the exercise panel).
  const tryClick = async (loc) => { await loc.first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(700); };
  await tryClick(page.getByRole("button", { name: /Séance/ }));
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  await tryClick(page.getByRole("tab", { name: "Ateliers" }));
  await tryClick(page.getByRole("button", { name: /Pièges/ }));
  await tryClick(page.locator("text=Mat du berger").first().locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: /Jouer/ }));
  await tryClick(page.getByRole("button", { name: /S.entraîner/ }));
  await measure("trap");
  await tryClick(page.getByRole("button", { name: /Pièges/ }));
  await tryClick(page.getByRole("tab", { name: "Ateliers" }));
  await tryClick(page.getByRole("button", { name: /Problèmes/ }));
  await tryClick(page.getByRole("button", { name: /Contre la montre/ }));
  await tryClick(page.getByRole("button", { name: "Remplacer" }));
  await measure("puzzle-timed");
  await browser.close();
  return results;
}

const CORE = ["review", "position", "exercise"];
let drift = 0;
for (const [label, viewport] of Object.entries(VIEWPORTS)) {
  if (only && only !== label) continue;
  const res = await run(label, viewport);
  const screens = Object.keys(res);
  console.log(`\n=== ${label} ${viewport.width}x${viewport.height} ===`);
  for (const name of Object.keys(ANCHORS)) {
    const row = screens.map((s) => { const r = res[s].rects[name]; return r ? `${s}: x${r.x} y${r.y} w${r.w} h${r.h} r${r.r}` : `${s}: -`; });
    // Strict comparison on the three core screens; the workshops (trap, timed puzzles) have their own header and vertical reserve, so their boards may legitimately differ (see below).
    const present = screens.filter((s) => CORE.includes(s)).map((s) => res[s].rects[name]).filter(Boolean);
    const ignore = name === "bubble" ? ["y", "h"] : [];
    const moved = ["x", "y", "w", "h", "r"].filter((k) => !ignore.includes(k)).filter((k) => present.length > 1 && Math.max(...present.map((p) => p[k])) - Math.min(...present.map((p) => p[k])) > 1);
    // Expected differences: the inspector box and tabs belong to the layout, the session count exists only in the exercise.
    const flag = moved.length ? `  <-- DRIFT on ${moved.join(",")}` : "";
    if (moved.length) drift++;
    console.log(`${name.padEnd(13)}${row.join(" | ")}${flag}`);
  }
  for (const s of screens) {
    const { overflowX, inner } = res[s];
    if (overflowX > 0) { drift++; console.log(`!! ${s}: horizontal overflow of ${overflowX}px`); }
    const board = res[s].rects.board;
    // Workshops: Galahad keeps the same inset from the board edge as on Review (this is the 6 px drift that was fixed with --coach-pad).
    const av = res[s].rects.avatar, rav = res.review.rects.avatar, rb = res.review.rects.board;
    if (label !== "desktop" && !CORE.includes(s) && av && board && rav && rb && Math.abs((av.x - board.x) - (rav.x - rb.x)) > 1) { drift++; console.log(`!! ${s}: Galahad inset from the board is ${av.x - board.x}px, ${rav.x - rb.x}px on review`); }
    if (label !== "desktop" && board && Math.abs(board.x - (inner[0] - board.r)) > 1) { drift++; console.log(`!! ${s}: phone board is not centred on the screen (x${board.x}, right ${board.r}/${inner[0]}); it may be narrower than the screen on a short phone, never off-centre`); }
  }
  console.log(`screenshots: ${out}/${label}-{review,position,exercise,trap,puzzle-timed}.png`);
}
console.log(drift ? `\n${drift} drift(s): fix or justify each one (see SKILL.md).` : "\nNo drift.");
