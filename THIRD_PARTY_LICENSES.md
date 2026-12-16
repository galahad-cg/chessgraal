# Licences and credits

Chessgraal is distributed under the **GNU GPL v3 or later** (see `LICENSE`), because it embeds the Stockfish engine (GPLv3).
Source code: to be published with any distribution (GPL obligation).

Chessgraal is not affiliated with Chess.com or Lichess. "Chess.com" and "Lichess" are trademarks of their owners;
they are mentioned only to describe importing games from their public APIs.

## Engine and data

| Item | Author / source | Licence |
|---|---|---|
| Stockfish 19 (WASM, `public/engine/`) | The Stockfish developers, <https://stockfishchess.org> | GPL-3.0 |
| Stockfish.js 19 (WebAssembly port, `stockfish` package 19.0.1) | Chess.com, LLC, <https://github.com/nmrugg/stockfish.js> | GPL-3.0 |
| Stockfish NNUE network (included in the `stockfish` package) | Chris Bao (sscg13) and the Stockfish developers | GPL-3.0 |
| "Round Table" pieces (react-chessboard's `defaultPieces` set) | Colin M.L. Burnett ("cburnett"), <https://en.wikipedia.org/wiki/User:Cburnett> | GPL-2.0 or later |
| Opening names (`src/data/openings.json`) | <https://github.com/lichess-org/chess-openings> | CC0 |
| Tactical puzzles (`src/data/puzzles.json`) | Lichess puzzle database, <https://database.lichess.org> | CC0 |
| Syzygy tablebases (endgames of 7 pieces or fewer), queried online at `tablebase.lichess.ovh` | Ronald de Man (Syzygy); Lichess server, <https://tablebase.lichess.ovh> | online service (nothing is bundled) |
| Fraunces and Inter fonts (`woff2` files from the `@fontsource-variable` packages, bundled in the app) | © The Fraunces Project Authors (<https://github.com/undercasetype/Fraunces>); © The Inter Project Authors (<https://github.com/rsms/inter>) | SIL Open Font License 1.1 |
| Endgames, catalogue positions, "Excalibur" piece set, Galahad avatar, icons | Chessgraal | GPL-3.0 or later |

## Libraries

| Package | Licence |
|---|---|
| react, react-dom, react-is | MIT |
| react-chessboard (including the "Round Table" piece set) and its dependencies | MIT |
| chess.js | BSD-2-Clause |
| @sentry/react (crash reports) and its @sentry/* dependencies | MIT |
| lucide-react (icons) | ISC |
| @capacitor/core, android, app, filesystem, local-notifications, share | MIT |
| @capacitor/synapse (Capacitor dependency) | ISC |
| @capacitor-community/text-to-speech | MIT |
| @dnd-kit/core, accessibility, utilities, modifiers (react-chessboard dependencies) | MIT |
| scheduler (react-dom dependency) | MIT |
| tslib | 0BSD |
| AndroidX (appcompat, coordinatorlayout, core-splashscreen), in the APK | Apache-2.0 |

Fonts: Fraunces and Inter are bundled (see the table above); the full OFL licence ships with the `@fontsource-variable/fraunces` and `@fontsource-variable/inter` packages.
Board sounds are synthesised by the application (`src/lib/boardSound.ts`): no audio sample is bundled.
Galahad's voice is the Android / browser speech synthesis.

## Personal data

All computation and storage are local. Only two uses go through the network: import by username (the public Chess.com and Lichess APIs) and, for positions of 7 pieces or fewer, the lookup in the Lichess server's tablebases (the position, as FEN, is sent to it).
