# Rework of what Galahad says — proposal

## Findings (current code)
- ~480 `L(fr, en)` sentences; only ~23 calls to `say`/`vary` (variants). The rest is a fixed template: same situation → same sentence.
- `vary` is fixed by the position (same move = same text when revisited, by design), but nothing prevents the same turn of phrase from being repeated from one bubble to the next. Only the opponent questions (`nextQuestionLine`) remember the latest sentences.
- A bubble stacks 3 to 5 sentences: verdict, "Best move: X", threats, **"−1.31 for you, against +0.62 with the best move."** (`scoreSentence`), "End of the line: you win 1 point of material" (`tally`). Numbers (centipawns, "points of material") are the least meaningful part for a human.
- No "advice" layer: Galahad describes, he does not teach (even though `openingPrinciples.ts` / `principleStats.ts` already know established principles).

## Principles
1. **One idea per bubble, 4 lines max**: a hook (what happened, in words), a "why" (a single reason), an optional "and now". The rest goes behind "See more" or scrolls inside the bubble.
2. **No engine numbers by default.** A verbal scale (equal / slightly better / clearly better / winning, and the shift from one category to another) computed from the win probability already used by `accuracy.ts`. The number stays in a tooltip / folded line for those who want it. Mates stay mates (never converted to cp).
3. **Intentional variety**: for each intention ("well played", "mistake", "quiet move", "threat"…) a small set of phrasings, drawn with a memory of the last N bubbles (like `nextQuestionLine`) and weighted by context (phase, streak of good moves, player level).
4. **One piece of advice, not a report**: at the end of some bubbles, a single tip drawn from established principles (develop, castle, centre…) tied to what just happened, never the same twice in a row. Established chess terms only.
5. The festive mood stays reserved for a knight's best move (unchanged).

## Before / after (examples)
| Situation | Today | Proposed |
|---|---|---|
| Piece left en prise | "Bxg4: the bishop falls. Too many attackers… Best move: Nf3. −1.31 for you, against +0.62 with the best move." | "Your bishop falls: it is attacked twice and defended once. Nf3 protected it and the game stayed level." |
| Average move | "−0.88 for you, against +0.62 with the best move." | "You were slightly better, now it is level." |
| End of a line | "End of the line: you win 1 point of material." | "At the end, you are a pawn up." |
| Good quiet move | "nothing spectacular, but it is the most solid move here" (always one of 4) | draw with memory + advice: "Not spectacular, but solid. Think about castling soon." |

## Phases and estimate
| Phase | Content | Effort |
|---|---|---|
| 1 | cp → words (`scoreSentence`, `tally`, `formatPawns` as a folded fallback); ~8 tests to adapt; FR + EN | 0.5–1 d |
| 2 | Hook / why / next structure, 4-line budget, "See more" (PositionCoach, `useCoachBubble`, ExerciseFeedback) | 1 d |
| 3 | Variant engine with memory (`pick(intent, ctx)`), migration of the ~25 most frequent sentences | 1–2 d |
| 4 | Advice layer tied to the existing principles | 2–3 d |
| 5 | FR/EN proofreading, tests, voice (`speech.ts` reads the same lines) | 0.5 d |

Recommendation: start with 1 + 2 (greatest perceived gain, low risk), then 3.
Risks: the regexes that re-read the texts (`ENGINE_SCORE_LINE`, `bestMoveLine`, finding weights, themes) must accept the new phrasings; tests that freeze sentences must be rewritten.
