
import type { ReviewResult } from './types';
import { readStoredJson } from "./storageSafety";

export type StoredGame = {
  id: string;
  date: string;
  white: string;
  black: string;
  result: string;
  accuracyWhite: number;
  accuracyBlack: number;
  blunders:number;
  mistakes:number;
  inaccuracies:number;
};

const KEY = 'chessgraal-history';

export function saveReview(review: ReviewResult) {
  const items = loadHistory();
  items.unshift({
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    white: review.game.headers.White ?? 'White',
    black: review.game.headers.Black ?? 'Black',
    result: review.game.headers.Result ?? '*',
    accuracyWhite: review.whiteAccuracy,
    accuracyBlack: review.blackAccuracy,
    blunders: review.moves.filter(m=>m.classification==='blunder').length,
    mistakes: review.moves.filter(m=>m.classification==='mistake').length,
    inaccuracies: review.moves.filter(m=>m.classification==='inaccuracy').length,
  });
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, 500)));
}

function loadHistory(): StoredGame[] {
  const parsed = readStoredJson(KEY, []);
  return Array.isArray(parsed) ? (parsed as StoredGame[]) : [];
}
