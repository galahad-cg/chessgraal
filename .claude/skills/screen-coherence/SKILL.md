---
name: screen-coherence
description: Audit and fix visual coherence between screens that show the same thing (Review, Position, Exercise, workshops, and any new screen reusing a board, Galahad's avatar and bubble, an eval bar, tabs, a badge or a button): same position, same size, same icon, same margins, no useless padding, no wrapped button row, no jump when switching tab, on desktop and on a phone. Use whenever the user mentions alignment, "no visual jump", padding, "components", buttons of different sizes or that shift, two icons for one action, a board not reaching the edge, or after touching the layout CSS or a button of one of these screens.
---

Goal: switching from one screen to another must never move an element that is the same or similar (board, Galahad's avatar and bubble, eval bar, tabs, counters, move strip, buttons). The fix goes into the **shared component or shared CSS variable**, not into a per-screen offset.

## 1. Measure (never judge by eye)
```bash
PORT=$(node .claude/skills/run-chessgraal/port.mjs)   # this working copy's own port
(npx vite --port $PORT --strictPort > /tmp/vite-$PORT.log 2>&1 &); sleep 6
node .claude/skills/screen-coherence/audit.mjs            # desktop 1280x900 and 1920x910 + landscape tablet 1180x820 (touch) + phone 393x852 + short phone 411x782
node .claude/skills/screen-coherence/audit.mjs --only mobile --extra moveStrip=.move-strip-bar
node .claude/skills/screen-coherence/audit.mjs --url https://chessgraal.pages.dev/   # the live site, after a deploy
node .claude/skills/screen-coherence/audit.mjs --engine webkit   # the iPhone's engine, `mobile` format only, about 1.5 min
```
Run the WebKit line too after a phone layout change (once: `npx playwright install webkit`). Its captures are named `webkit-mobile-*.png`.
It imports `legall.pgn`, analyses it, opens Review, Position and Exercise (strict comparison) plus a trap session (start, wrong move, mate, discovery; the opponent held to the main line), an opening session and a timed puzzle run, and prints one line per anchor (board, avatar, bubble, eval bar, session count, inspector, tabs) with its rectangle on each screen. `<-- DRIFT` = the anchor moves between screens; `!!` = horizontal overflow (of the page, or of Galahad's bubble once filled with a long text), a phone board that is not centred, a session button hidden under the bottom navigation, or (phones) Galahad's inset from the board edge in a workshop that differs from Review. Screenshots go to `.claude/skills/screen-coherence/out/` (ignored by git): **read them**, numbers do not show a double border or a cramped layout.
Add the anchors of the screen being worked on with `--extra name=css` (or in `ANCHORS` if it is permanent). Kill vite at the end: `Get-NetTCPConnection -LocalPort (node .claude/skills/run-chessgraal/port.mjs) -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }`.

Expected differences, not drift: the bubble's top/height (it is bottom aligned and follows its text), the session count (exercise only), the Review's player banner on a phone (its 32 px band stays empty on the other screens), the tabs hidden in an exercise.

**Run the whole audit, not only the screen the user showed**: every format, every screen. All formats together take more than 10 minutes: run them one `--only` at a time, in the background (`desktop wide tablet mobile short se small upright upright-big`). In a worktree, start vite from the worktree (it must measure your code); its own port (above) keeps it apart from the other threads' servers.

It also checks the buttons:
- `button <icon .classes> <-- SIZES DIFFER`: one icon-only button has two sizes from one screen (or row) to another.
- `look … icon lucide-…`: one action drawn with two icons (‹ ›, ↩, back).
- `!! … buttons on several lines` / `button heights`: a row of controls wraps, or mixes heights (375 px wide is where it happens).
- `!! … covered by …`: something drawn over a button eats part of its tap area.
- `!! … spills … out of its button`: a squeezed button lets its icon or label run over its edges (at 360x640, rows are only as wide as the board: the icon goes above the word).
- `!! … does not take the place of …`: a swapped set of buttons (`SLOTS`: Position's Edit eraser and undo over Exploration's arrows), with and without Galahad.
- `explore`, `panelMenu`, `eraser`, `undo` anchors: same place on every screen that has them.

It also checks Training's home, on every workshop:
- `weekCard`, `mainCard`: same place on every tab (on a phone the cards follow the panel's text, so their height on the page is not compared).
- `!! card “…”`: a title, a detail or a button is cut, touches the edge or runs over the picture, or two cards of a row differ in height.
- `icon drawing in .…`: the theme drawings have one size per kind of row.
- The faces that need data are seeded in localStorage: paused session, puzzle of the day missed then solved, theme of the day, favourites (`cards-*.png`).
- `!! <screen> was not reached`: a step's label changed. Fix the step first: without it the audit passes on the wrong screen. Workshop tabs are clicked as tabs of `.training-inspector`, since a card of the same name starts a session.

A new button, row or swapped set goes into `ANCHORS`, `LOOKS`, `ROWS` or `SLOTS`, and the state that shows it gets its own `measure`.

## 2. Fix, in this order
1. **A shared component exists?** See "Shared components" in `AGENT.md` (`BoardWorkspace`, `InspectorTabs`, `CoachMessage`/`CoachBubble`, `ReviewPlayerProfile`, `MoveStripBar`, `SelectField`, `SearchField`…). Reuse it; if a screen re-implements one, replace it.
2. **Shared variable before local offset**: `--coach-slot`, `--coach-pad`, `--coach-gap`, `--pos-tabs-h` (49 px), `--edge`. Change the variable, not a `margin`/`top` on one screen.
3. **No useless padding**: a wrapper whose only effect is a margin that another screen does not have is the usual culprit (e.g. `.training-center.is-exercising` padding, a `margin: 0 14px` on a coach box). Remove it rather than compensating elsewhere.
4. Per-screen CSS lives in `src/styles/views/lazy.css` (read only the useful ranges), polish in `08-polish-overrides.css`. Desktop media: `@media (--desktop)` (a wide window with a mouse, or a tablet held in landscape); phone: `@media (--phone)`; both are named once in `src/styles/media.css`, which a CSS file using them imports. Tap target sizes alone are written `(pointer: coarse)` first, so that a tablet keeps them. Position and Review share `.review-layout.game-review-layout`; check the exact class list of each (`position-layout`, `highlights-mode`) before writing a selector, a wrong `:not()` silently does nothing.
5. Stay in the layout: no change of colours, wording or behaviour; Galahad's moods are untouched.

## 3. Pitfalls already met
- Headless Chromium has classic scrollbars: `scrollbar-gutter: stable` then steals 15 px and fakes a misaligned board. The script injects zero-width scrollbars; a real phone has none. Do not "fix" a gutter that only exists headless.
- The import flow only exists at desktop size: the script sets up at 1280 px then resizes.
- Measure with the same position (start position) on all screens, otherwise the bubble text changes the height.
- An element can be absolute-positioned from a different parent on each screen (eval bar `top: 6px` vs `calc(var(--pos-tabs-h) + 4px)`): compare the final rectangles, not the CSS values.

- The `short` viewport (411x782 = a real phone once the system bars are off) is where the board is slightly narrower than the screen (406 px, 3 px margins, `--edge` 0). That is where Review/Position and the workshops drifted by 6 px: Galahad's inset must follow `--edge` everywhere (`--coach-pad`).
- **Phone rule: same as desktop.** Every tab is compared (tabs, avatar, board, eval bar). Trap and opening sessions put Galahad and the board exactly where Review does: the coach starts at `--board-top` and only shrinks when the rows under the board need it. A trap session shows no tab band behind Galahad (`:has(.trap-session, .calc-session)::before { display: none }`).
- Phones are emulated with a touch pointer: several rules are `(pointer: coarse)` only, a narrow window alone measures another layout.
- Known and not compared: the timed puzzle (own header, no Galahad), the panel's height (the page scrolls), a board hidden behind content. `small` (360x640) is the tightest phone format.
- Phone sessions above 700 px tall: the trap or opening name sits in the 32 px band above the board (the Review banner place), never under it; discovery buttons stay on the left, clear of the move bar and arrows.

- **Desktop rule: changing screen or tab never moves the board, the eval bar or the right-hand panel.** The audit sweeps every tab of Review, Position and Training at 1280 and 1920 px and compares the frame on all of them, no exception. A new tab or sub-navigation must be reachable by the sweep.
- A screen without an eval bar still reserves its column (`BoardWorkspace noEvalBar` renders `.review-eval-bar.is-reserved`); only the user's setting removes it, everywhere at once. Dropping the column on one tab shifted everything by 26 px.
- No horizontal padding on `.training-center` on desktop (it pushed the Training home 13 px further in than Review).

- **‹ › never move.** On every screen and state (Review, variation, Position, trap/opening discovery, exercise solution line and free play) the arrows and Galahad's head sit at the same place. A button that only exists in some states (↩, “Revenir”, “Suivant”) never shifts them: on desktop it goes after the arrows, on a phone before them. Desktop sessions: Galahad's fixed 134 px slot, then the moves, then name and choices. Phone discovery: the move bar is the last row.
- The sweep reaches the exercise's refutation line (`exercise-line`), solved state (`exercise-solved`) and free play (`exercise-free`). A new state with its own buttons or arrows gets its own `measure`.

- **Same control, same look.** The audit also compares the style (radius, border, fill, text) of ‹ ›, unselected tabs, strip moves, the coach bubble, primary and secondary buttons across all screens: `look <name> <-- DIFFERS` is a failure like a drift.
- ‹ › is `StepButton` and nothing else; its look is the one `button.step-button` rule. A screen places and sizes a shared control, it never restyles it (no per-screen border, radius, fill, colour, weight or font size).
- Only variants kept on purpose (excluded in `LOOKS`): the exercise answer buttons (`.answer-choice`). Do not add one to silence a report: fix it, or ask.

## Buttons: what the user has asked for
- **One control, one size, one place.** Passing from one tab or screen to another, a button that stays or takes another's place does not move by a pixel (menu, eraser, undo, ‹ ›, Explore).
- **One action, one icon.** ↩ (back to the game, leave a line) is the curved `Undo2`, never the right-angled `CornerUpLeft`. Before adding an icon, grep how the same action is drawn elsewhere.
- **Button width follows the role.** A row of actions (`.calc-choices`, `.exercise-actions`), end screens included, fills the line, in equal shares; an action alone on its line takes it whole; a small button inside a list row keeps the width of its text; an icon button has a fixed size. Main action on the right. The audit fails a `.calc-choices` that leaves a gap; it does not play a series to its end, so look at “Série terminée” by hand.
- A control wanted on “every screen” (Explore, favourite star, play, review) is checked on every screen that could have it, not only the one in the capture.
- Lists (workshops): icon-only Play and Review on every row, the whole row plays, one column of stars, 8 px between rows. Not measured: read the screenshots.

## 4. Finish
`npx tsc -b`, re-run the audit (desktop AND phone: a fix for one often moves the other), read the screenshots of the screens concerned, commit only the files touched (English message). In the reply: which drifts were found, which were fixed, which were kept on purpose and why.
