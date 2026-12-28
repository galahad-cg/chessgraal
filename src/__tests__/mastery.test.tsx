import { render } from "@testing-library/react";
import { Flame } from "lucide-react";
import MasteryHeading from "../components/training/MasteryHeading";
import { keepMedal, masteryMedal, masterySteps, nextMedal } from "../lib/mastery";
import { learnedOpenings, type OpeningStudy } from "../lib/openingBook";

beforeEach(() => localStorage.clear());

describe("mastery medals", () => {
  it("goes from the first one learned to all of them", () => {
    expect(masterySteps(21).map(({ from }) => from)).toEqual([1, 4, 7, 10, 13, 17, 21]);
    expect([0, 1, 4, 7, 12, 16, 20, 21].map((learned) => masteryMedal(learned, 21))).toEqual([null, "plastic", "wood", "bronze", "silver", "gold", "platinum", "diamond"]);
    expect([0, 1, 16].map((learned) => masteryMedal(learned, null))).toEqual([null, "plastic", "diamond"]);
  });

  it("keeps the medal when some are forgotten, and aims at a better one only", () => {
    expect(keepMedal("traps", "silver")).toBe("silver");
    expect(keepMedal("traps", "bronze")).toBe("silver");
    expect(keepMedal("endgames", null)).toBeNull();
    expect(nextMedal(8, 21, "silver")).toEqual({ id: "gold", left: 5 });
    expect(nextMedal(21, 21, "diamond")).toBeNull();
  });

  it("says what is learned, to review and left before the next medal", () => {
    const { container } = render(<MasteryHeading kind="traps" icon={Flame} learned={12} total={21} due={3} label="12 pièges appris sur 21" />);
    expect(container).toHaveTextContent("12 pièges appris sur 213 à revoir · encore 1 pour l’orArgent");
  });
});

it("counts an opening once per side, after two clean runs in a row", () => {
  const entry = (streak: number) => ({ streak, attempts: 3, dueAt: "", lastAt: "" }) as unknown as OpeningStudy[string];
  expect(learnedOpenings({ "w|Italian Game|*": entry(2), "w|Italian Game|Evans": entry(3), "b|Italian Game|*": entry(2), "w|Ruy Lopez|*": entry(1) })).toBe(2);
});
