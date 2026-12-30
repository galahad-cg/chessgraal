# Chessgraal — local chess analysis

Chessgraal analyses your chess games on your own machine: PGN import, a move-by-move review with Stockfish 19 (WebAssembly, in a Web Worker), a game library, position exploration, and personalised training commented by a coach (Galahad). No account, no paid API; your data stays in the browser.


https://github.com/user-attachments/assets/7156ddd3-ca80-49ed-a0ab-0822a0e95fb5


The interface is available in French (default) and English; it is chosen on first launch and can be changed in Settings.

## Features

### Games (library and import)
- PGN import (pasted or from a file, `FEN`/`SetUp` honoured) and import by **Chess.com** or **Lichess** username over a From/To period (public APIs, no key; duplicates are skipped, no incremental import).
- Local library as a notebook grouped by month: review, recent form, Elo, time control, ending and accuracy; search, filters, sorting, multi-select and batch analysis.
- Analyses are stored in IndexedDB (falling back to `localStorage`) and can be reopened; annotated PGN export (`[%eval]`, NAG, best move).
- Personal notes per move and per game in the review (✎ in the list, "Annotated" filter in the library), included in the PGN export.

### Game review
- Navigable board (keyboard, click or drag), evaluation bar, **Move**, **Summary** and **Curve** tabs.
- Classification of every move (known opening moves are marked "Book"), accuracy per side, recognised opening and the point where theory was left, `%clk` clocks, captured pieces.
- Stockfish lines (one by default, up to five in the Settings) to play out on the board, with commentary, evaluation of the displayed position and board sounds. At each half-move Galahad thinks out loud: line tally and "Why not …?" when the tempting move fails.
- Free exploration from any move, with a verdict on every move played.
- "Hide moves and verdict" mode: play your own move, then reveal the report.
- Review centred on the tracked player (username set in Settings, none by default).
- In the Summary, Galahad points out a recurring positional flaw (pawns, king, squares, bishop pair, pieces): a single point to work on, and nothing if no flaw repeats.

### Position
- **Exploration** (analysis, lines, Galahad), **Edit** (place pieces, Alt+drag to copy, Ctrl+click to place the last piece again, starts from the displayed position) and **Catalogue** (saved positions) tabs.
- Loading by FEN, choice of promotion piece, square annotations with right click.

### Training
- Exercise queue built from your own mistakes (inaccuracies, mistakes, blunders, missed mates), with spaced repetition and adaptive difficulty.
- Multi-move exercises up to a forced mate, progressive hints (threat, motif, then the commented solution on the third press), explanation of rejected moves, exploration after the exercise.
- Keyboard shortcuts on the action buttons: `I` hint (the third press gives the solution), `R` retry, `C` conclude or continue the game, `Enter` next exercise, `T` next of the same theme, `X` leave a line (also in the review's lines).
- Before you play, Galahad asks "What does the opponent want?" whenever one of your pieces is attacked, whether the threat is real or not (answers `A` to `D`, each with a coloured arrow on the board); **Progress** shows what you spot: mates, winning captures, false alarms.
- In exercises drawn from your games, when nothing threatens you, Galahad asks "Do you see a tactical signal?" and shows the pieces concerned (he then does not ask you to draw your checks and captures too, nor to name the same theme again after the move). He only states what the board proves; otherwise the question is not asked. A kind of signal you miss comes back first in your sessions and mixed puzzle sessions, until you find it twice in a row.
- In **Continue the game**, Stockfish answers your moves; step back with `←` to play the move you want to try instead: Galahad says what it is worth, and it is up to you to punish it.
- **Puzzles** tab: an offline bank of about 5,400 Lichess tactical puzzles (CC0), in mixed sessions (reviews + new ones) or by theme, with a personal rating; engine-free, with statistics kept apart from your games. Plus a **daily puzzle** (a challenge 200 to 400 points above your rating, day streak) and a **Time trial** mode (3 minutes, rising difficulty, ends on the 3rd mistake, record kept).
- **Endgames** tab: 44 fundamental endgames (opposition and key squares, the square rule, Lucena, Philidor, rook pawn on the 6th, rook against pawn on the 7th, rook against bishop or knight, bishop and knight, opposite-coloured bishops, queen or bishop against pawn…) played with a stated goal (win or draw), judged by Stockfish, in mixed sessions or by family, with spaced repetition.
- **Traps** tab: opening traps after 1.e4 or 1.d4, with a White / Black switch: White side (Scholar's mate, Légal, Fried Liver, Caro-Kann, Petrov, a 12-move mating line, Opera Game, Magnus Smith, Tarrasch, Dutch mate, Queen's Gambit Accepted, Two Knights Caro-Kann) or Black side (Blackburne-Shilling, Noah's Ark, Siberian trap, Elephant, Halosar, bishop mate, Englund, Lasker). You discover them move by move (`←` / `→` on the keyboard), then replay your moves from memory; the opponent answers on its own — and now and then with a variation that does not save it (another king escape, another piece moved) — and you learn the antidote as well.
- **My favourites**: tap the star of an opening (with its side and variation) or of a trap, then start a series of 5 rounds drawn from those favourites. Nothing is announced: the opponent follows theory, makes the mistake that opens a trap or parries it; what you missed comes back more often.
- **My repertoire** (folded at the head of the Openings workshop): your recurring opening positions, taken from your analysed games (White and Black, by opening), to replay from memory with their continuation; if your usual move clearly loses according to Stockfish, the engine's move is asked instead. Spaced repetition.
- **Themes** tab: your exercises sorted by tactical motif (fork, pin, hanging piece, defensive move, exposed king…, under their established names), each with the medal earned in the puzzles, to launch as a session: the higher the medal, the finer the mistakes it starts with. Once the position is solved, Galahad names the motif, and the one your game move offered the opponent; the review also shows them under your mistakes.
- **Exercise** (during a session), **Queue** and **Review** tabs (the latter groups **Progress**, which carries the diagnosis, and **Sessions**). **Progress** shows an accuracy curve game by game, missed and offered tactical motifs in your mistakes, neglected opening and endgame principles (king left in the centre, unpushed passed pawn, Tarrasch's rule, opposition, square rule, Lucena bridge, Philidor defence, bad bishop and open play against a knight…), per-opening statistics with the average loss in pawns over the first 10 moves ("Your Philidor Defence costs you 0.6 pawn on average", repeated in the Diagnostic) and a session on the mistakes of your costliest opening (when the exercise is the move that left theory, Galahad names the opening left and the known moves once the position is solved; the opening where you most often leave theory with a mistake is named, with the move and the known lines, and a session on those exits), **My endgames** (average loss in pawns by endgame type — queens, rooks, bishops, knights, minor pieces, pawns — and a session on the costliest one), game-by-game evolution of the loss in the opening and the endgame (latest games against the previous ones; "the loss is going down" only if the gap exceeds the noise), trends by theme, positional flaws that recur from one game to the next, with a session on the most frequent one that Galahad concludes by comparing it with the previous one. **Sessions** and **Diagnostic** (weaknesses, strengths, a 4-week plan, and **Facing your opponents**: accuracy, blunders and mistakes by phase compared with those of the players of your level the platform paired you with).

### Settings
Analysis depth (13 to 25, default 17; on a phone 13 to 20, default 13), board and piece appearance, sounds, coach style, tracked player, backup and restore of all data as JSON.

## Installation

Requirements: Node.js 20+ and npm.

```bash
npm install      # postinstall: copies Stockfish into public/engine/
npm run dev      # http://localhost:5173
```

If the engine does not start, check `public/engine/stockfish.js` (generated by `scripts/prepare-stockfish.mjs`) and the browser console.

| Command | Purpose |
|---|---|
| `npm run build` | `tsc -b && vite build` |
| `npm run preview` | preview the build |
| `npm run test` / `test:run` / `test:coverage` | Vitest (watch, single run, coverage) |

### Installable app (PWA)

The build contains a manifest (`public/manifest.webmanifest`), PNG icons (`public/icons/`, regenerable with `node scripts/make-icons.mjs`) and a service worker (`public/sw.js`): once served over HTTPS, the browser offers "Install app" (desktop, Android) or "Add to Home Screen" (iOS), and Chessgraal works offline. Locally, `npm run preview` is enough to try it; on a smartphone you need HTTPS hosting.

The engine runs better with cross-origin isolation: `public/_headers` sets the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers for Cloudflare Pages.

## Calculation conventions

- Stockfish scores are expressed from the point of view of the side to move. For a move: `CPL = max(0, before − (−after))`.
- Mates are handled separately (sign, distance), never as centipawns.
- **Accuracy** (a Chessgraal metric, calibrated on a sample of games): expected score `1 / (1 + exp(−cp/400))`, each move gets a grade `110 × exp(−0.1 × loss) − 10`, and a side's accuracy mixes the simple mean (75 %) and the harmonic mean (25 %) of these grades, so that bad moves weigh in.
- **Classification**: loss of expected score, with CPL as a safeguard. "Brilliant" moves are not awarded automatically.
- An exercise move is accepted if its loss does not exceed 0.50 pawn (when the comparison is usable).

## Limitations

- Results depend on depth; exercises may be evaluated at a different depth than the review.
- The tactical detectors (capture, missed mate, fork, pin, skewer, discovered attack, trapped piece, back-rank mate, overload, deflection, removal of the defender, double check) are careful teaching aids. They do not prove a forced win and their coverage is partial.
- Data is not synchronised between devices: use the JSON backup. At start-up the app asks the browser for persistent storage (`navigator.storage.persist()`), and a banner on the Games page reminds you to back up when the last backup is more than 30 days old.

## Stack

React 19, TypeScript, Vite, chess.js, react-chessboard 5, Stockfish 19 (WASM), Recharts, lucide-react, Vitest + Testing Library. Versions are in `package.json`. For the architecture and contribution rules, see [AGENT.md](AGENT.md).

## AI assistance

This project was developed with the help of AI coding assistants (code, tests and documentation). The author sets the direction and validates the result. The app itself calls no AI service at runtime: analysis is done locally by Stockfish.

## Privacy and licence

All computation is local; only import by username (the public Chess.com and Lichess APIs) and the Lichess tablebase lookup for endgames of 7 pieces or fewer (the position is sent) use the network. The published site also sends its crashes to Sentry (EU region): error, browser and version, no games, no username, no IP address. Chessgraal is free software under the **GNU GPL v3 or later** (`LICENSE`), because it embeds Stockfish (GPLv3); board sounds are synthesised, with no third-party samples. Any redistribution (APK, Play Store) must remain accompanied by the source code. Credits and licences of the components: `THIRD_PARTY_LICENSES.md`, and the Settings › Licences and credits screen. Not affiliated with Chess.com or Lichess.
