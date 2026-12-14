---
name: run-chessgraal
description: Launch, drive and screenshot Chessgraal (React/Vite app): import a PGN, analyse it, open a training exercise, ask for hints, play a move and read Galahad's reply. Use to run, start, screenshot or check a coach message in the real app.
---

Paths are relative to the project root. Tested on Windows (Git Bash), Node 24, Playwright's Chromium. The interface is in French by default, so the driver clicks French labels.

## Prerequisites

Playwright is a devDependency of the project (`npm install`); the browser is downloaded once: `npx playwright install chromium`.

## Launch (agent path)

```bash
PORT=$(node .claude/skills/run-chessgraal/port.mjs)   # this working copy's own port
(npx vite --port $PORT --strictPort > /tmp/vite-$PORT.log 2>&1 &); sleep 5
node .claude/skills/run-chessgraal/driver.mjs --play d6e5 --out <screenshot folder>
```

The driver imports `legall.pgn` (a 7-move game), analyses it (Stockfish WASM, duration shown as "Analyse : X s"; `--timeout ms` for long games), opens training with the player "Adv", takes `exercice.png`, `indice1..3.png`, plays the move `--play` (`--play ""` to play none) then `apres-coup.png`. It prints the visible buttons at the end. To test a rejected move, play `--play g4d1` (Bxd1, the game's mistake). Another scenario without mate: `--pgn liverie.pgn --play f6d5` (Nxd5 instead of Na5, player "Adv" by default; `--player` changes the name). For the "Compte : ton coup perd…" line: `--pgn opera.pgn --play f6e4` (Nxe4 losing a knight); that move also opens "Que répond l’adversaire ?" (A–D), `--answer A` answers it, captures `reponse.png` and prints the bubble. Success as bullets (a single exercise, player as White): `--pgn dame.pgn --white --play d1f3` (`--white` = board not flipped); with `--no-hints` (no hint asked), Galahad asks "Pourquoi ça marche ?" (A–D): `--answer B` answers it. "Vois-tu un signal tactique ?" (nothing threatens, knight e5 en prise): `--pgn faiblesse.pgn --white --no-hints --play "" --answer C` (`question.png` before the answer). `--line N` opens the line (recommended or refutation) and advances N half-moves (`ligne.png`): each half-move is commented, without a question (e.g. `--pgn dame.pgn --white --no-hints --play d1f3 --answer B --line 1`). Missed mate in 2 (Légal, Rxd1 instead of Fxf7+ Re7 Cd5#), faded mate: `--pgn mat.pgn --white --no-hints --play c3d5`; a fresh browser has no review streak, so Galahad plays 6. Fxf7+ Re7 (`exercice.png`) and Cd5# concludes. `--review` opens the review and captures `bilan.png` + `resume.png` (opening name). `--pgn a.pgn,b.pgn` imports several games in a row; `--stats` opens the Review tab ("Ouvertures et finales" section expanded) and prints "Mes ouvertures" (e.g. `--pgn legall.pgn,opera.pgn --play "" --stats` → "Défense Philidor, 2 parties"). `--solution` clicks "Solution" and prints the coach text (the expected move); the “Trace les flèches” step is passed by drawing the `--play` move as an arrow (it must be legal for the side to move, otherwise “Valider” stays disabled), and `--line` stops with the list of buttons when this exercise has no line to open; the order of exercises changes from one session to the next unless `--seed N` is given (seeds `Math.random` in the page: same seed, same exercise; try another seed to reach another exercise), so rerunning the driver before playing that move does not guarantee the same exercise. Theme question “Quel est le thème tactique ?” (A–D text answers, after a right move without hints): `--pgn dame.pgn --white --no-hints --play "" --answer B --trace d1f3 --validate --then d1f3` (`--trace` draws the arrows by right-drag for the “Trace les flèches” step, `--validate` clicks Valider, `--then` plays the move; captures `apres-then.png`). To stop: kill the vite process (`powershell Get-CimInstance Win32_Process` filtered on "vite" and the port `node .claude/skills/run-chessgraal/port.mjs` prints: never stop another working copy's server).

## Gotchas

- Tests must be silent. Any script that opens the app launches through `launchQuietBrowser(chromium)` (`quiet.mjs`), never `chromium.launch()`; to check what Galahad says, read `await page.evaluate(() => window.__spoken)`.
- Importing does nothing until "Analyser" is clicked: "Ajouter" alone leaves the game unanalysed, and training shows "0 position(s)".
- Training stays at 0 exercises until the "Mes parties" selector is set to a player name from the PGN (here "Adv").
- The file field does not exist before clicking "Importer"; the PGN is pasted into the `textarea`.
- A PGN with an illegal move gives "Aucune partie PGN valide trouvée" with no other error: validate the PGN with chess.js.
- Moves are played with the mouse. For Black the board is flipped; the driver reads the board rectangle from the page, so any window size works; `--white` when the player has White. Before the hints it answers “?” and draws one arrow (step 2 “Valider”), unless `--no-prelude`, `--trace` or `--validate` is given.
