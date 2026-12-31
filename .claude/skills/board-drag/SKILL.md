---
name: board-drag
description: Check that moving a piece works, by drag-and-drop and by two taps (piece then square), on every board (Review, Position exploration and edit, Exercise, trap, opening, my training, timed puzzle), with a finger on a phone and with the mouse on desktop. Use whenever a board, its options, its overlays or the CSS over it is touched, a new screen gets a board, react-chessboard is upgraded, or the user says a piece lifts but does not follow, stays stuck, disappears, does not drop, does not react to a tap or cannot be moved, even on a single screen.
---

Drag-and-drop broke more than once on one board while the others worked, and only after a given navigation: reading the code or trying one screen does not show it. Run the audit, it drags and taps on all of them.

## 1. Run
```bash
PORT=$(node .claude/skills/run-chessgraal/port.mjs)   # this working copy's own port
(npx vite --port $PORT --strictPort > /tmp/vite-$PORT.log 2>&1 &); sleep 6
node .claude/skills/board-drag/audit.mjs                # phone 390x844 (touch), landscape tablet 1180x820 (touch), desktop 1280x900 (mouse)
node .claude/skills/board-drag/audit.mjs --only phone
node .claude/skills/board-drag/audit.mjs --jobs 3       # sessions side by side (6 by default, about 2.5 min in all; fewer on a slow machine)
node .claude/skills/board-drag/audit.mjs --url https://chessgraal.pages.dev/   # the live site, after a deploy
node .claude/skills/board-drag/audit.mjs --how tap      # two taps only (or --how drag)
node .claude/skills/board-drag/audit.mjs --engine webkit # taps on the iPhone's engine (once: npx playwright install webkit)
```
Vite refuses a second server for the project ("Found another Vite dev process" in the log): pass the running one's port to the audit (`--port 5173`) and leave it running. Otherwise kill yours at the end: `Get-NetTCPConnection -LocalPort (node .claude/skills/run-chessgraal/port.mjs) -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }`.

On each board it drops a piece on an illegal square, then plays a legal move; Position edit also drags a palette piece and throws a piece off the board. A second pass does the same with two taps (clicks on desktop): the illegal square plays nothing, the legal one plays the move; in Position edit, the palette piece then a square. The game is imported and analysed once, then given to every session. What fails is played again on its own at the end: `passed alone, failed among the others` was the busy machine, not the board. A `FAIL` line names the board, the drag and what was seen; exit code 1. A screenshot taken while the piece is in hand goes to `out/` (ignored by git).

## 2. Read a failure
| Message | Where to look |
|---|---|
| two boards share an id / does not follow the pointer | Each `<Chessboard>` needs its own `id` (`BoardId` in `src/lib/boardTheme.ts`): the library finds its board by id in the whole page, and the training screen stays mounted, hidden |
| does not lift | `allowDragging` / `canDragPiece` of that board, or something drawn over the squares (open the screenshot) |
| stays on its square / left invisible / stays in hand | `draggingPieceGhostStyle`, `src/lib/useStuckPieceGuard.ts` |
| no slide back to the square | `onPieceDrop` goes through `withPieceReturn` (`src/lib/pieceReturn.ts`), on every board |
| the move did not land | the board's `onPieceDrop`, or `onSquareClick` for taps (`src/hooks/useMoveInput.ts`) |
| the palette piece was not placed (taps) | A tap on a draggable piece outside a square gets no click on touch (the library's mouse sensor takes the emulated mousedown): read it from the touch, see the palette in `PositionView.tsx` |
| most boards fail at once, unstyled screenshots | the CSS, not the drag: `git diff --stat` on `src/styles` |
| screen not reached | a label or a flow changed: update the steps in `audit.mjs` |

Any `document.querySelector` on `[data-square]` or a board id meets the hidden training boards too: keep the node that has a width.

## 3. Keep the audit true
- A new board, or a new mode that allows dragging, gets its own `step` in `audit.mjs`.
- Workshop tabs are clicked with `workshop(page, name)`: a card of the same name starts a session instead.
- The order is the test: a trap session is opened before Position and Review so that a hidden board exists. Do not reload between them.
- Touch is sent through CDP (`Input.dispatchTouchEvent`): Playwright's mouse does not go through the touch sensor of the library.
- An exercise opens with questions where dragging is off or draws arrows: they are answered first, at desktop size.
- After changing the audit, prove it still fails on a broken board (give the Position board the `id` of the trap board, `trap`, run, restore; removing the `id` breaks nothing, the others all have one).

## 4. Finish
Fix in the shared code, re-run both devices, `npx tsc -b`, commit only the files touched (English message). In the reply: which boards failed and why, what was fixed, and that a simulated finger is not a real phone.
