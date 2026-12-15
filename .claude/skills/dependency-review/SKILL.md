---
name: dependency-review
description: Review a dependency update (Renovate pull request, npm outdated, a major version) for Chessgraal and give a verdict, merge, merge after a check, or wait. Use whenever the user asks about a Renovate PR, a version bump, whether to upgrade a package, a package-lock change, or a build or test failure right after an update.
---

Renovate (`renovate.json`) opens PRs against `dev`, on Monday before 6 am: all non-major updates are grouped in one PR, a major update waits for approval in the dependency dashboard. CI runs `npm ci`, `npm run build`, `npm run test:run`. Green CI is necessary, not enough: several packages here are pinned, patched or native.

## 1. Read the change
```bash
gh pr list --base dev --author "app/renovate"          # open updates
gh pr view <n> --json title,body,files                 # what moves, with release notes
gh pr checks <n>                                       # CI state
```
Read the release notes and changelog of each moved package, looking for: breaking changes, removed or renamed APIs, new minimum versions (Node, TypeScript, React, Android), changed defaults.

## 2. Sensitive packages (check these first)
| Package | Why it is sensitive | What to do |
|---|---|---|
| `react-chessboard` (exact pin) | `patches/react-chessboard+5.12.4.patch` is applied by `patch-package` on install; a new version breaks or voids the patch, and drag and drop on every board depends on it | Never bump blindly: does the patch still apply (`npm ci` output), is it still needed upstream; then run skill `board-drag` |
| `stockfish` (exact pin) | WASM engine copied by `scripts/prepare-stockfish.mjs` on postinstall; UCI behaviour and score conventions | Check the postinstall output, run an analysis with skill `run-chessgraal`; scores are from the side to move, mate is not centipawns |
| `@capacitor/*` | Core, Android and CLI must stay on the same major; native side in `android/` | Align all of them; never build the APK unless asked; say if a native sync or Gradle change is implied |
| `chess.js` | SAN, FEN and move-generation behaviour feeds analysis, exercises and tests | Run the full vitest suite |
| `react`, `react-dom`, `react-is`, `@types/react*` | Move together | Keep versions aligned; `tsc -b` |
| `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom` | Toolchain: a major can change config, types or test environment | `tsc -b`, build, full suite |
| `lucide-react` | Icon renames or removals show up as type errors | `tsc -b` |
| `@fontsource-variable/*` | Fonts are referenced by package name in CSS | Check the build still emits the font files |
| `playwright` | Skills' scripts (`run-chessgraal`, `board-drag`, `screen-coherence`) use it | Re-run one skill script; browsers may need `npx playwright install` |

## 3. Verify in a worktree
A dependency task runs in its own worktree, and this is a case where `npm ci` is allowed inside it (see CLAUDE.md). Then:
```bash
npx tsc -b
npx vitest run <targeted files>     # full `npm run test:run` for a major or a sensitive package
npm run build                       # at the end
```
After a pull that changes `package-lock.json`, run `npm ci` in the main folder.

## 4. Verdict
Answer in French, short, one verdict per PR or per package:
- **Merge**: nothing sensitive moves, CI green, nothing found in the notes.
- **Merge after <check>**: name the one check (and do it if it is cheap).
- **Wait**: say what blocks it (breaking change, patch no longer applies, upstream bug) and what would unblock it.

Never merge the PR yourself, never push `main`. If a fix is needed, commit it on `dev` as usual. Do not paste changelogs: keep only what matters for this app.
