---
name: refactor-sweep
description: Periodic whole-project clean-up of Chessgraal. Runs simplify, code-review --fix, splits oversized files into components and hooks, removes duplication (DRY) and applies best practices, without changing behaviour or looks. Use when the user types `psr` (their shortcut for "Proceed Simplify and Review": the whole sweep, not only simplify and review), or asks for a refactor, a clean-up, a simplify or code-review --fix of the whole project, to split big files, to reuse components, or to "make the code as clean as possible".
---

`psr` means this whole skill, from the baseline to the final report. A sweep changes structure, never behaviour or appearance. It is run every week or two, often with a limited quota: work in passes, each one finished, verified and committed, so that stopping at any point leaves a clean repository. Start it from an empty context (`/clear` in the thread); this skill carries the method.

## 0. Ground rules (from CLAUDE.md, restated because a sweep breaks them easily)
- Work in a worktree, never in the main folder. Already in one (the usual case for the Deep thread): stay in it, and start with `git fetch origin && git rebase origin/dev` so the sweep begins on the latest `dev`. Otherwise create one (`git worktree add -b wt/sweep ../Chessgraal-worktrees/sweep origin/dev`). End of the sweep: commit, `git fetch origin`, `git rebase origin/dev`, verify, `git push origin HEAD:dev`, then clean up as CLAUDE.md says.
- Stage files by name, never `git add -A`: other threads write in the same repository.
- No sub-agents unless the user asks. Read only the useful ranges of large files, do not re-read a file just edited.
- Never build the APK, never bump the version, never touch `main`.

## 0b. Autonomy (the default for `psr`)
Run the whole sweep without asking for confirmation, from the baseline to the push to `dev` and the final report. The rules below are the decisions already taken: apply them instead of asking. In a doubtful case, take the conservative choice (leave the code as it is, note it in the report) rather than stopping.
Stop and ask only when:
- the baseline is red (do not refactor on a red base), or a pass cannot be brought back to green;
- continuing would need something these rules forbid (behaviour change, schema change, new dependency, touching `main`).
Do not ask to confirm a plan, a commit, a rebase or the push to `dev`: they are part of the sweep.

## 1. Baseline (before touching anything)
```bash
npx tsc -b && npx vitest run          # full suite: a refactor is where its ~45 s are worth it
```
If the baseline is red, stop and report: do not refactor on a red base. Note what you will measure afterwards: lines of the biggest files, number of tests.

## 2. Find the work
```bash
find src -name '*.ts' -o -name '*.tsx' | grep -v __tests__ | xargs wc -l | sort -rn | head -15
```
- Measure; do not trust the line counts written in `AGENT.md` (they go stale). A file above about 500 lines, or one that mixes state, effects, data derivation and rendering, is a candidate.
- Look for duplication with Grep: repeated JSX blocks, copy-pasted helpers, the same constant or regex in several files, near-identical hooks.
- Check the "Shared components" table of `AGENT.md` first: if something already exists, reuse it, do not extract a second one. Same control = same component on every screen.

## 3. Passes, in this order (one commit each, tests green between them)
1. **`simplify`**: run the `simplify` skill on the changed or targeted code (reuse, simplification, efficiency).
2. **`code-review --fix`**: run the `code-review` skill with `--fix`, at effort `high`, one source folder at a time (`src/lib`, `src/hooks`, `src/components/<area>`) rather than the whole tree at once, so each review stays reviewable. Judge each fix: keep only real defects and clear improvements, drop anything that changes behaviour by taste.
3. **Split large files**: extract in this order of preference, following the pattern already used in the project (see the "Large files" note of `AGENT.md`): pure functions into `lib/`, stateful logic into a `useXxx` hook in the same folder, a block of JSX with its own concern into a component. Keep the original file as the composition point, with the same public exports (re-export if other files import from it).
4. **DRY**: merge duplicates into the existing shared component or helper when two or more call sites truly share a reason to change. Three similar lines are not an abstraction; do not create a generic helper with many flags to merge two things that only look alike.
5. **Best practices**, where a defect is real: effects with missing or wrong dependencies, state that can be derived, stale closures, missing keys, `any` and unchecked casts, dead code and unused exports, inconsistent naming, comments that no longer match the code.

## 4. Never change
- Behaviour, rendering, and CSS output: a sweep must be visually and functionally a no-op. Do not reorder the imports of `src/styles/index.css` (cascade order), and do not touch the `react-chessboard` patch or the pinned `react-chessboard` and `stockfish` versions.
- Existing localStorage keys and their data shape; schema changes need an explicit migration and are out of scope here. A new key goes into `BACKUP_KEYS` (`src/lib/backup.ts`) or `NOT_BACKED_UP`.
- User-visible strings: every string stays in both `src/i18n/fr.ts` and `en.ts`. Galahad's texts in `lib/hints/` are product content: restructure the code, not the wording.
- Stockfish score handling (side to move, mate is not centipawns) and chess vocabulary: no renames of established terms.
- Tests: never weaken or delete a test to make a refactor pass. A test that fails after a pure refactor means the refactor changed behaviour.

## 5. Verify after each pass
```bash
npx tsc -b
npx vitest run                         # full suite: includes the guard tests (storageKeys, storageSafety, frenchText, noFrenchQuotes, fixedPlurals)
```
Then, by what was touched:
- layout or components shared by Review, Position, Exercise: skill `screen-coherence`;
- a board, its options or an overlay: skill `board-drag`;
- Galahad's avatar or an icon: skill `galahad-coherence`;
- performance claims: measure on a production build, never on `vite dev`.
At the end of the sweep run `npm run build`. Never say a check passed without having run it; separate verified, deduced and to be tested.

## 6. Commits and report
- One commit per pass or per extraction, message in English saying what moved and why (`Extract the line-reading hooks out of ExercisePanel`).
- Final report, short, in French: what was done (files before and after, lines saved), what was considered and dropped and why, what was not verified, and one proposal for the next sweep (the next biggest file or the next duplicate cluster). When the quota is running low, stop between passes, commit, and say where to resume.
