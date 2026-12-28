import { getAnalysis, loadAnalyses } from "./analysisStore";
import { collectPlayerSamples } from "./diagnosticSamples";
import { inputPending } from "./inputPending";
import { loadLibrary } from "./library";
import { restoreMoveFacts, saveMoveFacts } from "./moveFacts";
import { warmFlawKind } from "./recurringFlaw";
import { exerciseThemes, isFault, punishThemes } from "./tacticThemes";
import { buildAnalysisItems } from "./trainingQueue";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let last: Promise<void> = Promise.resolve();

/** Works out, in short batches, the themes and flaws of a game just analysed: Training finds them ready when it is opened. */
export function warmTraining(gameId: string): Promise<void> {
  // One game at a time, even if the analyses end faster.
  last = last.then(() => warm(gameId)).catch(() => undefined);
  return last;
}

async function warm(gameId: string): Promise<void> {
  const analysis = getAnalysis(gameId);
  const game = loadLibrary().find(({ id }) => id === gameId);
  if (!analysis || !game) return;
  const own = collectPlayerSamples([analysis], [game], "").flatMap((sample) => sample.moves.map(({ move }) => move));
  const tasks = [
    ...buildAnalysisItems({ games: [game], analyses: [analysis] }, "").flatMap(({ move }) => (move ? [() => exerciseThemes(move)] : [])),
    ...own.map((move) => () => warmFlawKind(move)),
    ...own.filter(isFault).map((move) => () => { exerciseThemes(move); punishThemes(move); }),
  ];
  while (tasks.length) {
    if (inputPending()) { await pause(100); continue; }
    const until = performance.now() + 25;
    while (tasks.length && performance.now() < until) tasks.shift()!();
    await pause(20);
  }
  // What an earlier launch kept is read first: the save replaces everything.
  await restoreMoveFacts(loadAnalyses());
  saveMoveFacts(loadAnalyses);
}
