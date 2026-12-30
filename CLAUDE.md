# Chessgraal — instructions for Claude Code

Project: React 19 + TypeScript + Vite, chess.js, Stockfish WASM, Vitest.

## Context
- `AGENT.md` is a short summary (OK to read); its "Shared components" table lists what to reuse before coding a board, a tab or a badge. History is in `git log`.
- Do not re-read a file already read in the conversation or one that was just edited.
- Read only the useful ranges (offset/limit) of large files (`src/styles/*.css`, `ExercisePanel.tsx`, `hints.ts`, `LibraryPanel.css`).

## Direction
- Chessgraal helps its user **improve at chess** from their own games: PGN import → Stockfish analysis → exercises drawn from their mistakes → diagnosis and workshops (openings, endgames, traps, puzzles), with the teaching coach Galahad. Everything is local and offline, with no paid API.
- Delivered as web (PWA) and as an Android APK (Capacitor, `com.chessgraal.app`, version in `android/app/build.gradle`).
- Priority: analysis, trends, training. Playing against Stockfish is deprioritised (do not suggest it).

## Working conventions
- End of a task: commit; finish with a single proposal for the next iteration.
- Chess vocabulary: established terms only (Lichess themes: "Defensive move", "Exposed king"…), never a made-up name. Galahad's festive mood (`data-mood="knight"`) is reserved for a knight's best move: do not generalise it.
- Never build the APK unless asked. Release APK: do not bump the version (only a deploy bumps it), then `npm run android:build`.
- Version (three numbers), bumped by each deploy according to the user's words: "mep" alone = last number +1 (1.0.4 → 1.0.5, and 1.0.9 → 1.0.10); "mep mineur" or "mep feature" = second number +1, last back to 0 (1.0.4 → 1.1.0); "mep majeur" = first number +1, others back to 0 (1.0.4 → 2.0.0). Never move the first two numbers without being asked. `versionCode` always +1; `versionName`, `package.json` and `package-lock.json` carry the same version.

## Parallel threads (Git worktrees)
Several threads work on this repository at once: any task that modifies files runs in its own worktree, never in the main folder. Read-only questions need none.
- Already in a worktree: stay in it. Otherwise, from the main folder: `git fetch origin`, `git worktree add -b wt/<name> ../Chessgraal-worktrees/<name> origin/dev`.
- No install in a worktree: all share the main folder's `node_modules` through the junction `../Chessgraal-worktrees/node_modules`. If it is missing, from the main folder: `New-Item -ItemType Junction -Path ..\Chessgraal-worktrees\node_modules -Target "$PWD\node_modules"`. Never delete it recursively (that empties the main folder's `node_modules`): `cmd /c rmdir` removes the link only.
- Run `npm ci` inside a worktree only if its task changes dependencies or runs `scripts/build-endgames.mjs`. When a pull in the main folder changes `package-lock.json`, run `npm ci` there.
- Reference package files by name (`url("@fontsource-variable/…")`), never `../node_modules/…`: a worktree has none, and the build silently leaves the file out.
- Never run checkout, stash, reset or `git add -A` in the main folder, and never touch another thread's worktree.
- A test server takes the working copy's own port (`npx vite --port $(node .claude/skills/run-chessgraal/port.mjs) --strictPort`, the skills' default): never a fixed port, never another thread's server.
- The automatic `tsc` hook checks the session's project folder: in a worktree you created yourself, run `npx tsc -b` there.
- End of a task: commit, `git fetch origin`, `git rebase origin/dev`, verify, `git push origin HEAD:dev` (never `main` unless asked).
- Then, if the main folder is clean and on `dev`, `git pull --ff-only` there (otherwise say so), and remove the worktree and branch you created for the task. "Filename too long": `Remove-Item -Recurse -Force -LiteralPath '\\?\<full path>'`, then `git worktree prune`.
- Exception: a deploy ("mep") and APK builds run in the main folder, once it is clean and up to date.

## Repository tooling (`.claude/`)
- Automatic `tsc -b` hook after every Edit/Write of a `.ts`/`.tsx` file in `src/` (errors are returned in context): no need to run `tsc` by hand after a small change.
- Pre-approved permissions: `npx tsc|vitest|vite`, `git status|diff|log|add|commit`, `node .claude/skills`.
- Skill `run-chessgraal`: launch the app, import a PGN, analyse, drive training and take screenshots (Playwright).
- Skill `screen-coherence`: run whenever the layout of Review, Position or Exercise (or a new screen reusing the board, Galahad, tabs) is touched, or when asked to align screens: it measures every shared element across screens (desktop + phone) and fixes drifts in the shared component or variable.
- Skill `board-drag`: run whenever a board, its drag options or an overlay over it is touched, a screen gets a board, or a piece does not follow or drop: it drags a piece and moves it by two taps on every board (touch and mouse).
- Skill `galahad-coherence`: run whenever the appearance of Galahad's avatar changes (or a favicon, an Excalibur piece, an Android icon): it propagates to board pieces, favicons, PWA/launcher/notification icons and settings.

## Replies
- Answer only what is asked. No restating the question, no recap of what is visible in the diff.
- No unrequested options: give a recommendation, not a survey.
- End of a task: 1 to 3 lines (what changed, what was actually verified).
- Do not paste code in the chat when it is written in the files.

## Tools
- Edit for small changes, never rewrite a whole file.
- Grep/Glob before Read; independent calls in parallel.
- No sub-agents unless explicitly asked.
- Verify with targeted `npx vitest run <file>` or `npx tsc -b`; run the full build only at the end of a task.
- Filter long command output.

## Docs
- Update `README.md` / `AGENT.md` only on request or when a real feature ships, with a short addition (no rewrite).

## Reliability reminders
- Stockfish scores are from the point of view of the side to move; convert before comparing. Mate ≠ centipawns.
- A new `chessgraal-…` localStorage key goes into `BACKUP_KEYS` (`src/lib/backup.ts`) or into `NOT_BACKED_UP` (`src/__tests__/storageKeys.test.ts`): run that test, CI fails otherwise.
- Preserve existing localStorage keys. Never claim a test/build passed without having run it.
