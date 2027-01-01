// Cross-screen alignment audit: measures the same anchors on Review, Position and Exercise, at desktop and phone size,
// and prints every anchor that moves from one screen to another. Usage (vite already running):
//   node .claude/skills/screen-coherence/audit.mjs [--port <default: port.mjs>] [--url https://chessgraal.pages.dev/] [--out <folder>] [--only desktop|wide|tablet|mobile|short, se|small|upright|upright-big] [--extra name=css,name2=css2] [--engine webkit]
// --engine webkit is the iPhone's engine: it runs the `mobile` format only, unless --only says otherwise.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { launchQuietBrowser } from "../run-chessgraal/quiet.mjs";
import { devPort } from "../run-chessgraal/port.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const playwright = createRequire(root + "/")("playwright");
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const url = arg("url", `http://localhost:${arg("port", String(devPort))}/`); // the live site after a deploy
const out = resolve(arg("out", resolve(root, ".claude/skills/screen-coherence/out")));
const engine = arg("engine", "chromium");
const isChromium = engine === "chromium";
const only = arg("only", isChromium ? "" : "mobile");
mkdirSync(out, { recursive: true });
const pgn = readFileSync(resolve(root, ".claude/skills/run-chessgraal/legall.pgn"), "utf8");

// Elements that exist on several screens and must not jump. Add more with --extra name=css.
const ANCHORS = {
  board: ".review-live-board",
  avatar: ".coach-avatar",
  bubble: ".coach-bubble",
  evalBar: ".review-eval-bar",
  // ‹ › that step through moves: always at the same place, whatever the screen.
  prevArrow: '.review-live-inspector button[aria-keyshortcuts="ArrowLeft"], button[aria-label="Coup précédent"], button.step-button[aria-keyshortcuts="ArrowLeft"]',
  nextArrow: '.review-live-inspector button[aria-keyshortcuts="ArrowRight"], button[aria-label="Coup suivant"], button.step-button[aria-keyshortcuts="ArrowRight"]',
  // Round chevron pastille that goes back (Review, Position, Exercise, workshops, import…): same size and place on every screen that has one.
  backBtn: ".back-bar-button:not(.heading-action)",
  // “Explore” in the heading of the training screens: same place on each.
  explore: ".back-bar-button.heading-action",
  // Position's panel buttons: menu, then Edit's eraser and undo, which take the place of Exploration's arrows (see SLOTS).
  panelMenu: ".position-menu .position-icon-button",
  eraser: ".position-eraser",
  undo: ".position-undo",
  sessionCount: ".inspector-session",
  inspector: ".review-live-inspector, .training-inspector",
  tabs: ".inspector-tabs, [role=tablist]",
  // Training's resting screen: the week, then the cards that open a session.
  weekCard: ".training-week",
  mainCard: ".play-card.is-main",
};
for (const pair of arg("extra", "").split(",").filter(Boolean)) { const [k, ...v] = pair.split("="); ANCHORS[k] = v.join("="); }

// Same control = same look on every screen (corners, border, fill, text, icon): a screen that restyles one is a disparity even
// when it sits at the right place. Disabled and pulsing states are compared separately.
const LOOKS = {
  prevArrow: ANCHORS.prevArrow,
  nextArrow: ANCHORS.nextArrow,
  tab: '[role="tablist"] [role="tab"][aria-selected="false"]',
  stripMove: ".review-move-strip button:not(.selected)",
  bubble: ".coach-bubble",
  segment: ".segmented button:not(.is-active):not(:disabled)",
  primaryButton: ".primary-button",
  secondaryButton: ".secondary-button:not(.answer-choice, .exercise-return)", // answers, ↩ are their own variants
  backButton: ".back-bar-button",
  mainCard: ".play-card.is-main",
  mainCardTitle: ".play-card.is-main .play-card-title",
  mainCardAction: ".play-card.is-main .play-card-action",
  smallCard: ".play-card:not(.is-main, [data-state])",
  smallCardTitle: ".play-cards-grid:not(:has(> :nth-child(4))) > .play-card:not(.is-main) .play-card-title", // three on a row have theirs a little smaller
  returnArrow: ".strip-return, .line-nav-return, .exercise-return", // ↩ (back to the game or the exercise): accented, and the same everywhere
};
// Same action = same icon: these looks also compare the lucide icon's name.
const NAMED_ICON = ["prevArrow", "nextArrow", "returnArrow", "backButton"];
// Rows of controls: their buttons stay on one line, at one height.
const ROWS = ".exercise-actions:has(> .step-button), .move-strip-bar, .line-nav, .review-live-controls, .position-edit-bar";
// A screen that swaps one set of buttons for another keeps their slots: these anchors of one screen sit where those of
// the other do, in the order written: undo takes ‹, on computer as on a phone.
const SLOTS = [["Édition", ["undo", "eraser"], "Exploration", ["prevArrow", "nextArrow"]]];

// "short" = a real phone once the system bars are taken off (411x782): the board is slightly narrower than the screen there, which is where Review/Position and the workshops used to drift apart.
// "tablet" = a touch tablet held in landscape: desktop view, with the touch target sizes. "upright" and "upright-big" = the same held upright: phone view.
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, wide: { width: 1920, height: 910 }, tablet: { width: 1180, height: 820, touch: true }, mobile: { width: 393, height: 852 }, short: { width: 411, height: 782 }, se: { width: 375, height: 667 }, small: { width: 360, height: 640 }, upright: { width: 820, height: 1180, touch: true }, "upright-big": { width: 1024, height: 1366, touch: true } };

const isTouch = (viewport) => viewport.touch ?? viewport.width <= 900;

const NO_SCROLLBAR = "*::-webkit-scrollbar{width:0!important;height:0!important}";

async function run(label, viewport) {
  const browser = await launchQuietBrowser(playwright[engine], isChromium ? { args: ["--hide-scrollbars"] } : {});
  // Only Chromium can turn touch on afterwards: elsewhere a phone has its touch pointer from the start, set-up included.
  const page = await browser.newPage({ viewport: VIEWPORTS.desktop, hasTouch: !isChromium && isTouch(viewport) });
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.addInitScript(() => localStorage.setItem("chessgraal-language-v1", "fr"));
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /^Importer( une partie| mes parties)?$/ }).first().click();
  await page.getByRole("button", { name: "Coller un PGN" }).click({ timeout: 3000 }).catch(() => {});
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Analyser", exact: true }).click();
  await page.getByRole("button", { name: /Commencer la revue|Démarrer/ }).or(page.getByRole("checkbox", { name: /Masquer les coups/ })).first().waitFor({ timeout: 120000 });
  await page.getByRole("button", { name: "Réglages" }).first().click();
  await page.locator("summary", { hasText: "Général" }).click();
  await page.getByLabel("Pseudo du joueur suivi").fill("Adv");
  await page.getByLabel("Pseudo du joueur suivi").blur();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  // The import flow only exists at desktop size: set up there, then resize.
  // Overlay scrollbars like a real phone / the user's screenshots: a classic gutter would fake a 15 px offset.
  await page.addStyleTag({ content: NO_SCROLLBAR });
  await page.setViewportSize(viewport);
  // Phones: a touch pointer too, several layout rules are `(pointer: coarse)` only.
  if (isChromium && isTouch(viewport)) await (await page.context().newCDPSession(page)).send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.waitForTimeout(800);
  if (isTouch(viewport) && !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches))) console.log("!! touch emulation did not apply");

  const results = {};
  const measure = async (screen, wait = 1500) => {
    await page.mouse.move(0, 0); // no hover colour left by the last click
    await page.waitForTimeout(wait);
    results[screen] = await page.evaluate(({ anchors, rows }) => {
      const visible = (s) => [...document.querySelectorAll(s)].find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
      const rects = {};
      for (const [name, css] of Object.entries(anchors)) {
        // Training's cards exist twice: in the panel (phone), and in the centre, hidden behind that panel on a phone.
        let e = (/Card$/.test(name) && visible(`.training-inspector ${css}`)) || visible(css);
        // A board that content is drawn over (Training home, Position's catalogue on a phone) is not on screen.
        if (e && (name === "board" || /Card$/.test(name) && !e.closest(".training-inspector"))) { const c = e.getBoundingClientRect(); if (!e.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2))) e = null; }
        if (!e) { rects[name] = null; continue; }
        const b = e.getBoundingClientRect();
        rects[name] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right), b: Math.round(b.bottom) };
      }
      // Sessions fit the screen without scrolling: no control may slide under the bottom navigation.
      const navTop = Math.min(...[...document.querySelectorAll(".app-tabs")].map((n) => n.getBoundingClientRect()).filter((b) => b.height > 0 && b.top > window.innerHeight / 2).map((b) => b.top), window.innerHeight);
      const hidden = [...document.querySelectorAll(".trap-session button, .exercise-actions button")].filter((x) => { const b = x.getBoundingClientRect(); return b.height > 0 && b.bottom > navTop + 1; }).map((x) => x.innerText.trim() || x.getAttribute("aria-label"));
      const shown = (x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(x).visibility !== "hidden"; };
      const broken = [];
      for (const row of document.querySelectorAll(rows)) {
        const boxes = [...row.querySelectorAll(":scope > button, :scope > .position-menu > button")].filter(shown).map((x) => x.getBoundingClientRect());
        if (boxes.length < 2) continue;
        const middles = boxes.map((b) => b.top + b.height / 2), heights = boxes.map((b) => Math.round(b.height));
        const name = "." + [...row.classList].join(".");
        if (Math.max(...middles) - Math.min(...middles) > 2) broken.push(`${name}: buttons on several lines`);
        else if (Math.max(...heights) - Math.min(...heights) > 1) broken.push(`${name}: button heights ${[...new Set(heights)].join(" / ")}`);
      }
      // A row of actions fills its line, in equal shares (only an icon button keeps its own size).
      for (const row of [...document.querySelectorAll(".calc-choices")].filter(shown)) {
        const boxes = [...row.querySelectorAll(":scope > button")].filter(shown);
        if (!boxes.length) continue;
        const line = row.getBoundingClientRect(), end = Math.max(...boxes.map((x) => x.getBoundingClientRect().right));
        const widths = boxes.filter((x) => x.innerText.trim()).map((x) => x.getBoundingClientRect().width);
        if (line.right - end > 2 || Math.max(...widths) - Math.min(...widths) > 2) broken.push(`.calc-choices: the buttons do not share the whole line (${widths.map(Math.round).join(" / ")} of ${Math.round(line.width)})`);
      }
      // Every icon-only button on screen, named by its icon and classes: one control, one size.
      const icons = [...document.querySelectorAll("button")].filter((x) => shown(x) && !x.innerText.trim() && x.querySelector("svg.lucide")).map((x) => {
        const icon = [...x.querySelector("svg.lucide").classList].filter((c) => c.startsWith("lucide-")).pop().slice(7);
        const classes = [...x.classList].filter((c) => !/^(is-|has-|selected|active|step-cue)/.test(c)).sort().join(".");
        const b = x.getBoundingClientRect();
        return { id: `${icon} .${classes}`, size: `${Math.round(b.width)}x${Math.round(b.height)}` };
      });
      // Nothing may eat part of a button's tap area: its middle and the middle of each side answer to it.
      const covered = [];
      // A button partly scrolled out of its list or move strip is not covered.
      const clipped = (x, b) => { for (let p = x.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === "visible" && s.overflowY === "visible") continue; const c = p.getBoundingClientRect(); if (b.left < c.left - 1 || b.right > c.right + 1 || b.top < c.top - 1 || b.bottom > c.bottom + 1) return true; } return false; };
      for (const x of document.querySelectorAll("button:not(:disabled)")) {
        if (!shown(x) || x.closest(".react-chessboard, [id*=chessboard], .square-keys")) continue; // .square-keys: keyboard and screen reader only, never hit by a pointer
        const b = x.getBoundingClientRect();
        if (clipped(x, b)) continue;
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        for (const [px, py] of [[cx, cy], [b.x + 3, cy], [b.right - 3, cy], [cx, b.y + 3], [cx, b.bottom - 3]]) {
          if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue;
          const hit = document.elementFromPoint(px, py);
          // Scrolled under the navigation bar: not a covering.
          if (!hit || x.contains(hit) || hit.closest("label")?.contains(x) || hit.contains(x) || hit.closest(".app-tabs, .app-sidebar")) continue;
          covered.push(`${x.getAttribute("aria-label") || x.innerText.trim().split("\n")[0]} covered by .${[...hit.classList].join(".") || hit.tagName.toLowerCase()}`);
          break;
        }
      }
      // A button's icon and label stay inside it: a squeezed button lets them spill over its edges.
      for (const x of document.querySelectorAll("button")) {
        if (!shown(x) || x.closest(".react-chessboard, [id*=chessboard], .square-keys")) continue; // .square-keys: keyboard and screen reader only, never hit by a pointer
        const b = x.getBoundingClientRect();
        const parts = [];
        const walk = (node, left, right) => {
          for (const child of node.childNodes) {
            let rects = [];
            if (child.nodeType === 3 && child.textContent.trim()) { const range = document.createRange(); range.selectNodeContents(child); rects = [...range.getClientRects()]; }
            else if (child.nodeType === 1) {
              const s = getComputedStyle(child);
              if (s.position === "absolute" || s.position === "fixed" || s.display === "none" || s.visibility === "hidden") continue;
              const c = child.getBoundingClientRect();
              if (s.display !== "contents" && child.tagName.toLowerCase() === "svg") rects = [c];
              else walk(child, ...(s.overflowX === "visible" ? [left, right] : [Math.max(left, c.left), Math.min(right, c.right)]));
            }
            for (const r of rects) if (r.width > 1) parts.push([Math.max(r.left, left), Math.min(r.right, right)]);
          }
        };
        const clips = getComputedStyle(x).overflowX !== "visible";
        walk(x, clips ? b.left : -Infinity, clips ? b.right : Infinity);
        const spill = Math.max(0, ...parts.map(([l, r]) => Math.max(b.left - l, r - b.right)));
        if (spill > 1) covered.push(`${x.getAttribute("aria-label") || x.innerText.trim().split("\n")[0]}: icon or label spills ${Math.round(spill)}px out of its button`);
      }
      // Cards that open a session: two on a row share their height, nothing written on one is cut or runs over its picture.
      const cards = [...document.querySelectorAll(".play-card")].filter(shown);
      const cardName = (x) => `card “${x.querySelector(".play-card-title").innerText}”`;
      for (const x of cards) {
        const b = x.getBoundingClientRect(), art = x.querySelector(".play-card-art").getBoundingClientRect();
        for (const part of x.querySelectorAll(".play-card-title, .play-card-details, .play-card-actions, .play-card-action:not(.is-round)")) {
          const p = part.getBoundingClientRect();
          if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== "inline-flex" || p.right > b.right + 1 || p.bottom > b.bottom - 4 || p.top < b.top + 4) covered.push(`${cardName(x)}: .${part.classList[0]} is cut or touches the edge`);
          if (p.left < art.right - 1 && p.right > art.left + 1 && p.top < art.bottom - 1 && p.bottom > art.top + 1) covered.push(`${cardName(x)}: .${part.classList[0]} runs over the picture`);
        }
        const twin = cards.find((y) => y !== x && Math.abs(y.getBoundingClientRect().top - b.top) < 2);
        if (twin && Math.abs(twin.getBoundingClientRect().height - b.height) > 1) covered.push(`${cardName(x)}: not as tall as its neighbour`);
      }
      // In the panel, the cards take the whole width of the column.
      const group = [...document.querySelectorAll(".training-inspector .play-cards")].find(shown), column = group?.closest(".training-inspector-content");
      if (column) {
        const style = getComputedStyle(column), inner = column.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        if (Math.abs(inner - group.getBoundingClientRect().width) > 2) covered.push("the cards do not take the whole width of the column");
      }
      // Theme drawings: one size per kind of row.
      for (const x of [...document.querySelectorAll(".theme-picture")].filter(shown)) {
        const b = x.getBoundingClientRect(), g = x.querySelector("svg").getBoundingClientRect();
        icons.push({ id: `drawing in .${x.parentElement.classList[0] ?? x.parentElement.tagName.toLowerCase()}`, size: `${Math.round(g.width)}x${Math.round(g.height)}` });
        if (g.left < b.left - 1 || g.right > b.right + 1 || g.top < b.top - 1 || g.bottom > b.bottom + 1) covered.push("a theme drawing runs out of its frame");
      }
      return { rects, hidden, broken, icons, covered, overflowX:document.documentElement.scrollWidth - window.innerWidth, inner: [window.innerWidth, window.innerHeight] };
    }, { anchors: ANCHORS, rows: ROWS });
    results[screen].looks = await page.evaluate(({ looks, named }) => {
      const found = {};
      for (const [name, css] of Object.entries(looks)) {
        const e = [...document.querySelectorAll(css)].find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(x).visibility !== "hidden"; });
        if (!e) continue;
        const s = getComputedStyle(e);
        const icon = e.querySelector(":scope > svg");
        const state = e.disabled ? " (off)" : e.classList.contains("step-cue") ? " (cue)" : "";
        const arrow = name.endsWith("Arrow");
        found[name + state] = [
          `radius ${s.borderRadius}`,
          `border ${s.borderTopWidth} ${s.borderTopColor}`,
          `fill ${s.backgroundColor}`,
          name.endsWith("Button") || arrow || name === "bubble" || /Card/.test(name) ? "" : `height ${Math.round(e.getBoundingClientRect().height)}`,
          arrow ? `icon ${icon ? Math.round(icon.getBoundingClientRect().width) : 0} opacity ${s.opacity}` : `text ${s.fontSize} ${s.fontWeight}`,
          named.includes(name) && icon ? [...icon.classList].filter((c) => c.startsWith("lucide-")).pop() : "",
        ].filter(Boolean).join(" · ");
      }
      return found;
    }, { looks: LOOKS, named: NAMED_ICON });
    // A bubble too long for its box scrolls down, never sideways. The messages met here are short: each bubble is filled to make
    // it scroll, once measured and photographed, then given its own text back.
    await page.screenshot({ path: `${out}/${label}-${screen.replace(/[ /’']+/g, "_")}.png` });
    results[screen].bubble = await page.evaluate(async () => {
      const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      let scrolled = 0, sideways = 0;
      for (const bubble of document.querySelectorAll(".coach-bubble")) {
        if (!bubble.getBoundingClientRect().height) continue;
        const filler = document.createElement("p");
        filler.style.cssText = "margin:0;flex-basis:100%";
        filler.textContent = "Les Noirs tiennent le centre et gardent une position solide. ".repeat(12);
        bubble.insertBefore(filler, bubble.querySelector(":scope > .coach-more-below"));
        await painted();
        const { overflowX } = getComputedStyle(bubble);
        if (bubble.scrollHeight > bubble.clientHeight + 2 && (overflowX === "auto" || overflowX === "scroll")) {
          scrolled++;
          sideways = Math.max(sideways, bubble.scrollWidth - bubble.clientWidth);
        }
        filler.remove();
      }
      return { scrolled, sideways };
    });
  };

  // A step that stops reaching its screen would pass without a word: it says so.
  const reached = (screen, anchor) => { if (!results[screen]?.rects[anchor]) console.log(`!! ${screen} was not reached: update the steps`); };

  await page.getByRole("button", { name: "Parties" }).first().click();
  await page.waitForTimeout(800);
  const start = page.getByRole("button", { name: "Commencer la revue" });
  if (await start.count()) await start.click();
  await page.getByRole("button", { name: /Démarrer/ }).click({ timeout: 3000 }).catch(() => {});
  await measure("review");
  const tryClick = async (loc) => { await loc.first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(700); };
  // The workshop's own tab: the cards carry the same names (“Problèmes”), and pressing one starts a session.
  const workshop = (name) => tryClick(page.locator(".training-inspector").getByRole("tab", { name }));
  const sweep = async (prefix, selector) => {
    const all = page.locator(`${selector} >> visible=true`);
    for (let i = 0; i < await all.count(); i++) {
      const name = ((await all.nth(i).innerText().catch(() => "")) || String(i)).split(String.fromCharCode(10))[0].trim();
      await tryClick(all.nth(i));
      await measure(`${prefix}/${name}`, 600);
    }
  };
  await sweep("Revue", ".review-layout [role=tab]");
  // A move of one's own opens a variation: its ↩ button must not push the arrows.
  await tryClick(page.getByRole("tab", { name: "Coup" }));
  await tryClick(page.locator('[data-square="d2"]'));
  await tryClick(page.locator('[data-square="d4"]'));
  await measure("review-variation");
  await page.getByRole("button", { name: "Position", exact: true }).first().click();
  await measure("position");
  await page.getByRole("button", { name: "Entraînement" }).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /^Mes erreurs/ }).click();
  await measure("exercise");

  // Workshops: a trap session and a timed puzzle run (they live in the Training panel, not in the exercise panel).
  await tryClick(page.getByRole("button", { name: /Séance/ }));
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  await workshop("Pièges");
  // The trap's opponent picks its reply at random: hold it to the main line.
  await page.evaluate(() => { Math.random = () => 0; });
  await tryClick(page.locator("text=Mat du berger").first().locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: /Jouer/ }));
  await measure("trap");
  // The same trap played: a wrong move, then the line to its mate (each has its own message and buttons).
  const tapMove = async (from, to) => { for (const s of [from, to]) await tryClick(page.locator(`[data-square="${s}"]`)); await page.waitForTimeout(1500); };
  await tapMove("a2", "a3");
  await measure("trap-wrong");
  for (const [from, to] of [["e2", "e4"], ["f1", "c4"], ["d1", "h5"], ["h5", "f7"]]) await tapMove(from, to);
  await measure("trap-done");
  await tryClick(page.getByRole("radio", { name: "Ligne principale" }));
  await measure("trap-discovery");
  await tryClick(page.getByRole("button", { name: /Pièges/ }));
  await workshop("Problèmes");
  await tryClick(page.getByRole("button", { name: /Contre la montre/ }));
  await tryClick(page.getByRole("button", { name: "Remplacer" }));
  await measure("puzzle-timed");
  await tryClick(page.getByRole("button", { name: "Abandonner" }));
  await measure("puzzle-over");
  // Opening learner: same session frame as a trap, with a taller practice row.
  await page.reload();
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: NO_SCROLLBAR });
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  await workshop("Ouvertures");
  await tryClick(page.getByRole("button", { name: /^Jouer · / }));
  await tryClick(page.getByRole("button", { name: "Jouer", exact: true }));
  await measure("opening");
  reached("opening", "board");

  // Every tab of every screen: switching tab must never move the board or the right-hand panel.
  await page.reload();
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: NO_SCROLLBAR });
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  await sweep("Entraînement", ".training-inspector .inspector-tabs button");
  for (const s of ["Problèmes", "Ouvertures", "Pièges", "Finales"]) reached(`Entraînement/${s}`, "mainCard");
  // A workshop session, then the same screen once it is paused: the main card says “Reprendre” and gets its second button.
  await workshop("Problèmes");
  await tryClick(page.locator(".play-card.is-main >> visible=true"));
  await measure("puzzle-session");
  reached("puzzle-session", "board");
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  if (!(await page.locator(".play-card.has-second >> visible=true").count())) await tryClick(page.locator(".back-bar-button:not(.heading-action) >> visible=true"));
  await workshop("Problèmes");
  await measure("cards/paused");
  if (!(await page.locator(".play-card.has-second >> visible=true").count())) console.log("!! cards/paused was not reached: update the steps above");
  // Every other face of the cards: puzzle of the day missed then solved, theme of the day, favourites.
  for (const ok of [false, true]) {
    await page.evaluate((won) => {
      const read = (key) => JSON.parse(localStorage.getItem(key) ?? "null");
      const daily = read("chessgraal-puzzle-daily-v1");
      const state = read("chessgraal-puzzles-v1") ?? { version: 1, rating: 1500, entries: {}, themes: {} };
      localStorage.setItem("chessgraal-puzzles-v1", JSON.stringify({ ...state, log: [{ id: daily.id, theme: "fork", puzzleRating: 1500, ok: won, ratingAfter: 1500, at: new Date().toISOString() }] }));
      localStorage.setItem("chessgraal-favorites-v1", JSON.stringify({ openings: [{ color: "w", family: "Italian Game", variation: null }], traps: ["berger"] }));
    }, ok);
    await page.reload();
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: NO_SCROLLBAR });
    await tryClick(page.getByRole("button", { name: "Entraînement" }));
    await workshop("Problèmes");
    const state = ok ? "solved" : "failed";
    await measure(`cards/${state}`);
    if (!(await page.locator(`.play-card[data-state=${state}] >> visible=true`).count())) console.log(`!! cards/${state} was not reached: update the steps above`);
  }
  for (const name of ["Ouvertures", "Pièges"]) { await workshop(name); await measure(`cards/favourites ${name}`); }
  await page.evaluate(() => { for (const key of ["chessgraal-favorites-v1", "chessgraal-puzzles-v1"]) localStorage.removeItem(key); });
  await tryClick(page.getByRole("button", { name: "Position", exact: true }));
  await sweep("Position", ".review-layout [role=tab]");
  // A line of one's own on Position brings its ↩ too.
  await tryClick(page.getByRole("tab", { name: "Exploration" }));
  await tryClick(page.locator('[data-square="d2"]'));
  await tryClick(page.locator('[data-square="d4"]'));
  await measure("position-variation");
  // Galahad hidden: Exploration and Edit then start at the same height.
  const galahad = (on) => page.evaluate((v) => localStorage.setItem("chessgraal-position-galahad-v1", v), on ? "1" : "0");
  await galahad(false);
  await page.reload();
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: NO_SCROLLBAR });
  await tryClick(page.getByRole("button", { name: "Position", exact: true }));
  for (const tab of ["Exploration", "Édition"]) {
    await tryClick(page.getByRole("tab", { name: tab }));
    await measure(`no-galahad/${tab}`, 600);
  }
  await galahad(true);
  // Exercise free play (its own ‹ ›): solve the first mistake of legall.pgn, then “Continuer”. Arrow questions are drawn with a right drag, hence the desktop size meanwhile.
  await page.reload();
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: NO_SCROLLBAR });
  await page.setViewportSize(VIEWPORTS.desktop);
  await tryClick(page.getByRole("button", { name: "Entraînement" }));
  // A reload reopens the Training tab that was shown (a workshop here): go back to “Mon jeu”, where the exercise button lives.
  await tryClick(page.getByRole("tab", { name: "Mon jeu" }));
  // The session opened above is unfinished: the home screen may offer to resume it instead.
  await tryClick(page.getByRole("button", { name: /^(Mes erreurs|Reprendre ·)/ }));
  await tryClick(page.locator(".exercise-actions button").filter({ hasText: "?" }));
  await page.waitForTimeout(2500);
  const middle = async (square) => { const b = await page.locator(`[data-square="${square}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await page.mouse.move(...await middle("d6"));
  await page.mouse.down({ button: "right" });
  await page.mouse.move(...await middle("e5"), { steps: 8 });
  await page.mouse.up({ button: "right" });
  await tryClick(page.getByRole("button", { name: /Valider/ }));
  // Refutation line (variation bar on desktop, move strip on a phone): a move that drops the bishop, → opens the line, Escape leaves it.
  await tryClick(page.locator('[data-square="a7"]'));
  await tryClick(page.locator('[data-square="a6"]'));
  await page.waitForTimeout(5000);
  await page.setViewportSize(viewport);
  await page.keyboard.press("ArrowRight");
  await measure("exercise-line", 2500);
  if (!results["exercise-line"].rects.prevArrow) console.log("!! exercise-line was not reached: update the steps above");
  await page.keyboard.press("Escape");
  await page.setViewportSize(VIEWPORTS.desktop);
  await page.keyboard.press("c"); // “Que répond l’adversaire ?” must be answered before “Réessayer” shows
  await page.waitForTimeout(1500);
  await tryClick(page.getByRole("button", { name: /Réessayer/ }));
  await page.waitForTimeout(1500);
  await tryClick(page.locator('[data-square="d6"]'));
  await tryClick(page.locator('[data-square="e5"]'));
  await page.waitForTimeout(5000);
  await page.keyboard.press("c"); // answers the theme question
  await page.waitForTimeout(1500);
  await page.setViewportSize(viewport);
  await measure("exercise-solved");
  await tryClick(page.getByRole("button", { name: /Continuer/ }));
  await page.setViewportSize(viewport);
  await measure("exercise-free", 2500);
  if (!results["exercise-free"].rects.prevArrow) console.log("!! exercise-free was not reached: update the steps above");
  await browser.close();
  return results;
}

const CORE = ["review", "position", "exercise"];
const FRAME = ["board", "evalBar", "inspector", "prevArrow", "nextArrow", "avatar", "backBtn", "explore", "panelMenu", "weekCard", "mainCard"];
// Without Galahad the panel's rows move up together: those screens are only compared with each other (SLOTS).
const MOVED_UP = ["prevArrow", "nextArrow", "panelMenu"];
let drift = 0;
for (const [label, viewport] of Object.entries(VIEWPORTS)) {
  if (only && only !== label) continue;
  const shot = isChromium ? label : `${engine}-${label}`;
  const res = await run(shot, viewport);
  const screens = Object.keys(res);
  console.log(`\n=== ${shot} ${viewport.width}x${viewport.height} ===`);
  const isDesktop = isTouch(viewport) ? viewport.width >= 1000 && viewport.width / viewport.height >= 1.2 : viewport.width > 900;
  for (const name of Object.keys(ANCHORS)) {
    // The frame (board, eval bar, right-hand panel, ‹ ›, Galahad's head) is compared on every screen and tab; the rest on the three core screens.
    const compared = screens.filter((s) => res[s].rects[name] && !(s.startsWith("no-galahad/") && MOVED_UP.includes(name)) && (FRAME.includes(name) || (!isDesktop && name === "tabs") || CORE.includes(s)));
    if (!compared.length) continue;
    // The bubble follows its text; on a phone the panel's height follows its content (the page scrolls).
    const keys = ["x", "y", "w", "h", "r"].filter((k) => !(name === "bubble" && (k === "y" || k === "h")) && !(!isDesktop && /Card$/.test(name) && k === "y") && !(!isDesktop && name === "inspector" && k === "h") && !(isDesktop && name === "panelMenu" && k === "y")); // the menu follows the arrows, under Galahad's bubble in Exploration
    const groups = [];
    for (const s of compared) {
      const r = res[s].rects[name];
      const group = groups.find((g) => keys.every((k) => Math.abs(g.r[k] - r[k]) <= 1));
      if (group) group.screens.push(s); else groups.push({ r, screens: [s] });
    }
    if (groups.length > 1) drift++;
    console.log(`${name.padEnd(13)}${groups.length > 1 ? "<-- DRIFT" : "ok"} (${compared.length} screens)`);
    for (const g of groups) console.log(`    x${g.r.x} y${g.r.y} w${g.r.w} h${g.r.h}: ${g.screens.join(", ")}`);
  }
  const names = [...new Set(screens.flatMap((s) => Object.keys(res[s].looks)))].sort();
  for (const name of names) {
    const groups = new Map();
    for (const s of screens) { const look = res[s].looks[name]; if (look) groups.set(look, [...(groups.get(look) ?? []), s]); }
    if (groups.size < 2) continue;
    drift++;
    console.log(`look ${name} <-- DIFFERS`);
    for (const [look, where] of groups) console.log(`    ${look}
        ${where.join(", ")}`);
  }
  for (const prefix of ["Position", "no-galahad"]) {
    for (const [from, anchors, to, targets] of SLOTS) {
      const rectsOf = (screen, names) => names.map((n) => res[`${prefix}/${screen}`]?.rects[n]).filter(Boolean);
      const a = rectsOf(from, anchors), b = rectsOf(to, targets);
      if (a.length < anchors.length || b.length < targets.length) { drift++; console.log(`!! ${prefix}: ${anchors} (${from}) / ${targets} (${to}) not reached: update the steps or SLOTS`); continue; }
      // Under Galahad's bubble (desktop, coach shown) Exploration's row is lower by design.
      const height = prefix === "no-galahad" || !isDesktop ? ["y"] : [];
      const off = a.flatMap((r, i) => ["x", "w", "h", ...height].filter((k) => Math.abs(r[k] - b[i][k]) > 1).map((k) => `${k} ${r[k]} vs ${b[i][k]}`));
      if (off.length) { drift++; console.log(`!! ${prefix}: ${anchors} (${from}) do not take the place of ${targets} (${to}): ${off.join(", ")}`); }
    }
  }
  const sizes = new Map();
  for (const s of screens) for (const { id, size } of res[s].icons) {
    const bySize = sizes.get(id) ?? sizes.set(id, new Map()).get(id);
    bySize.set(size, (bySize.get(size) ?? new Set()).add(s));
  }
  for (const [id, bySize] of [...sizes].sort()) {
    const all = [...bySize.keys()].map((k) => k.split("x").map(Number));
    if ([0, 1].every((i) => Math.max(...all.map((v) => v[i])) - Math.min(...all.map((v) => v[i])) <= 1)) continue;
    drift++;
    console.log(`button ${id} <-- SIZES DIFFER`);
    for (const [size, where] of bySize) console.log(`    ${size}: ${[...where].join(", ")}`);
  }
  for (const s of screens) {
    const { overflowX, inner, hidden, broken, covered } = res[s];
    for (const line of covered) { drift++; console.log(`!! ${s}: ${line}`); }
    for (const line of broken) { drift++; console.log(`!! ${s}: ${line}`); }
    if (!isDesktop && hidden.length) { drift++; console.log(`!! ${s}: under the bottom navigation: ${hidden.join(", ")}`); }
    if (overflowX > 0) { drift++; console.log(`!! ${s}: horizontal overflow of ${overflowX}px`); }
    if (res[s].bubble.sideways > 0) { drift++; console.log(`!! ${s}: Galahad's bubble scrolls sideways by ${res[s].bubble.sideways}px once its text is long`); }
    const board = res[s].rects.board;
    // Workshops: Galahad keeps the same inset from the board edge as on Review (this is the 6 px drift that was fixed with --coach-pad).
    const av = res[s].rects.avatar, rav = res.review.rects.avatar, rb = res.review.rects.board;
    if (!isDesktop && !CORE.includes(s) && !s.startsWith("no-galahad/") && av && board && rav && rb && Math.abs((av.x - board.x) - (rav.x - rb.x)) > 1) { drift++; console.log(`!! ${s}: Galahad inset from the board is ${av.x - board.x}px, ${rav.x - rb.x}px on review`); }
    if (!isDesktop && board && Math.abs(board.x - (inner[0] - board.r)) > 1) { drift++; console.log(`!! ${s}: phone board is not centred on the screen (x${board.x}, right ${board.r}/${inner[0]}); it may be narrower than the screen on a short phone, never off-centre`); }
  }
  console.log(`long text in the bubble: scrolled on ${screens.filter((s) => res[s].bubble.scrolled).length} of ${screens.length} screens`);
  console.log(`screenshots: ${out}/${shot}-*.png`);
}
console.log(drift ? `\n${drift} drift(s): fix or justify each one (see SKILL.md).` : "\nNo drift.");
