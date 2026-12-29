---
name: galahad-coherence
description: Propagate Galahad's appearance (avatar: knight, colours per theme, outline, rim, eye) everywhere it is reused — Excalibur board pieces, favicons, PWA icons, Android launcher and notification icons, settings. Use automatically whenever the avatar's drawing or colours, a favicon, an Excalibur piece or an Android icon is touched, or when asked to "update Galahad's dependencies", "match the avatar", "everywhere".
---

Source of truth: the **avatar** (`CoachCyberAvatar` in `src/components/training/ExerciseFeedback.tsx`, the `BOARD_KNIGHT` path of `src/lib/boardPieces.tsx`, the theme `--pc-*` variables, the `.coach-avatar` overrides of `05-coach-galahad.css` / `08-polish-overrides.css`). Everything else depends on it and must resemble it: silhouette, theme colours, outline, rim, highlight, shadow, eye.

The Excalibur knight and Galahad are always the same knight: same drawing, same proportions (`KNIGHT_SQUASH`), same body colours, centred on x = 16, in the avatar, the board and every icon. Only the animations, the eye's colours and the mouth belong to Galahad. A change to one is made to both; `appFavicon.test.ts` fails when an icon keeps an old path.

Core rule: a knight's colour or outline is **never** adjusted only on `.coach-avatar`. It goes into the theme's `--pc-*` variables (`01-base-themes.css`, 5 themes: tokyo, sienne, clair, broceliande, broceliande-clair), otherwise the avatar diverges from the board pieces. Only the board, the ring, the crown and the avatar's shadow remain specific to `.coach-avatar`.

## Dependencies to resynchronise (all of them, on every change)
1. **Excalibur board pieces** (`renderCyberPiece`, `CYBER_SHAPES`, `CYBER_PALETTE` in `lib/boardPieces.tsx`): the black knight = Galahad (one path for the piece and the avatar, `CYBER_SHAPES.N`, with `KNIGHT_EYE`, `KNIGHT_MARKS` and `KNIGHT_LIPS`; the favicons repeat it by hand; the eye's two facets, `.coach-iris-shade` and `.coach-iris-shine`, are on the avatar and the favicons only, there as black 26% and white 32%), and the 5 other pieces (pawn, rook, bishop, queen, king) take the same treatment (outline `--pc-outline(-w)`, `rim`, `shine`, `shade`, details, eye) in both colours. If the avatar's style changes beyond colours (thicknesses, highlight, shadow), apply it to the rendering of all pieces.
2. **Theme `--pc-*` colours** in `src/styles/01-base-themes.css` (black pieces = the avatar's knight, white pieces = white Galahad).
3. **Favicons** `public/favicon*.svg` (one black per theme: `favicon`=Tokyo, `-light`=light Sienne, `-sienne`, `-broceliande`, `-broceliande-clair`): same colours as the theme's `--pc-b-*`, eye in the accent colour. Then the white variants: update the `BLACK` table of `scripts/make-white-favicons.mjs` and run `node scripts/make-white-favicons.mjs`. Then the browser tab icons `public/tab-<theme>.svg` (that knight without its tile, as large as the canvas; the only ones the tab shows): `node scripts/make-tab-icons.mjs`. A new theme goes into its `THEMES` table.
4. **PWA icons and `public/favicon.ico`**: `node scripts/make-icons.mjs` (from `public/favicon-sienne.svg`; `app-192/512.png`, the knight alone for computers, from `public/tab-sienne.svg`) if the Sienne favicon changes.
5. **Android**: `node scripts/make-android-icons.mjs` (Playwright's Chromium) regenerates the launcher icon (from `favicon-sienne.svg`, same knight as the PWA icons but on an amber background, so the APK and the installed PWA can be told apart), the large notification icon `drawable-nodpi/ic_large_galahad.png` and the launch screen `drawable-nodpi/ic_splash_galahad.png` (both from `favicon-sienne.svg`); the small status-bar icon `res/drawable/ic_stat_galahad.xml` is the silhouette of the knight path (eye hollowed out): update it by hand if the path changes; `iconColor` in `capacitor.config.ts` = Sienne's accent colour. **Do not build the APK** unless asked.
6. **Settings and other screens**: they use `CoachAvatarBadge` (Settings, loading, language choice, library) and therefore follow the avatar by themselves; only check that none has a hard-coded colour.
7. **Dev galleries**: `/?galahad` (animations) and `/?bulles` (bubbles) to check the avatar in every state.

## Verify
- `npx tsc -b` and `npx vitest run src/__tests__/appFavicon.test.ts src/__tests__/reviewSettings.test.ts`.
- In the browser (`preview_start`): a board with the pieces in **at least one dark and one light theme** (Settings > theme), Galahad's avatar next to it, and the tab favicon; compare tints and outlines. Look at the regenerated Android PNGs (`mipmap-xxxhdpi/ic_launcher.png`, `drawable-nodpi/ic_large_galahad.png`).
- Summarise what was resynchronised and what was not (APK not rebuilt).
