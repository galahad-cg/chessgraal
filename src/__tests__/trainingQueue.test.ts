import { describe, expect, it } from "vitest";
import { buildLatestItems, type PracticeItem } from "../lib/trainingQueue";
import type { ReviewMove } from "../lib/types";

const move = (overrides: Partial<ReviewMove>): ReviewMove => ({
  ply: 9, color: "w", san: "a3", uci: "a2a3", bestUci: "e2e4", fenBefore: "8/8/8/8/8/8/8/K6k w - - 0 1",
  evalBefore: 300, evalAfterForMover: -200, cpLoss: 120, classification: "inaccuracy", ...overrides,
} as ReviewMove);

const attempt = (played: ReviewMove): PracticeItem => ({ ply: played.ply, classification: played.classification, accepted: false, date: "2025-01-01T00:00:00Z", move: played });

describe("buildLatestItems", () => {
  it("garde les tentatives passées, sauf un coup ancien qui gardait le mat forcé", () => {
    const keptMate = move({ fenBefore: "7k/8/8/8/8/8/8/K7 w - - 0 1", evalBeforeMate: 1, evalAfterMate: -1, evalAfterForMover: 99900, cpLoss: 100 });
    const fault = move({});
    const items = buildLatestItems([], { attempts: 2, successes: 0, themes: {}, recent: [attempt(keptMate), attempt(fault)] }, { entries: {} } as never);
    expect(items.map((item) => item.move?.fenBefore)).toEqual([fault.fenBefore]);
  });
});
