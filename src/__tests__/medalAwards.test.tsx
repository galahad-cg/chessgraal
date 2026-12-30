import { act, fireEvent, render, screen } from "@testing-library/react";
import { Flame } from "lucide-react";
import MasteryHeading from "../components/training/MasteryHeading";
import MedalWonDialog from "../components/training/MedalWonDialog";
import { markMedalsShown, medalShower, pendingMedals, seedShownMedals } from "../lib/medalAwards";
import { emptyPuzzleState, keepPuzzleHints, loadPuzzleState, openPuzzle, PUZZLE_STORAGE_KEY, recordPuzzleAttempt, seenPuzzleHints } from "../lib/puzzles";
import type { MedalId, ThemeRatings } from "../lib/themeRatings";

const store = (themes: ThemeRatings) => localStorage.setItem(PUZZLE_STORAGE_KEY, JSON.stringify({ ...emptyPuzzleState(), themes }));
const rated = (medal: MedalId | null, rating = 1300, played = 60) => ({ rating, played, medal });
const record = { id: "s", startedAt: "", completedAt: "", status: "completed", planned: 10, completed: 8, attempts: 10, successes: 8, durationSeconds: 372 } as const;

beforeEach(() => localStorage.clear());

describe("medals waiting for their award", () => {
  it("takes the medals already held as presented", () => {
    store({ fork: rated("bronze") });
    expect(pendingMedals()).toEqual([]);
    seedShownMedals();
    expect(pendingMedals()).toEqual([]);
  });

  it("keeps a new medal out of sight until it is presented", () => {
    store({ fork: rated("bronze") });
    seedShownMedals();
    store({ fork: rated("silver"), pin: rated("plastic") });
    expect(pendingMedals()).toEqual([{ id: "fork", from: "bronze", to: "silver" }, { id: "pin", from: null, to: "plastic" }]);
    expect([medalShower()("fork", "silver"), medalShower()("pin", "plastic")]).toEqual(["bronze", null]);
    markMedalsShown(pendingMedals());
    expect(pendingMedals()).toEqual([]);
    expect(medalShower()("fork", "silver")).toBe("silver");
  });

  it("hides a workshop's new medal in its heading, then shows it", () => {
    seedShownMedals();
    const { container } = render(<MasteryHeading kind="traps" icon={Flame} learned={1} total={21} label="1 piège appris sur 21" />);
    expect(container).not.toHaveTextContent(/Plastique|encore/i);
    act(() => markMedalsShown(pendingMedals()));
    expect(container).toHaveTextContent("Encore 3 pour le boisPlastique");
  });
});

describe("award window", () => {
  it("presents one medal with what the next one needs", () => {
    const onClose = vi.fn();
    render(<MedalWonDialog awards={[{ id: "fork", from: "wood", to: "bronze" }]} themes={{ fork: rated("bronze", 1214, 50) }} record={record} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Médaille de bronze débloquée !" })).toHaveAccessibleDescription(/Fourchette.*Argent : encore 186 Elo et 35 problèmes.*8\/10 exercices · 80 % de réussite · 6 min 12 s/);
    expect(screen.getByText("SÉANCE TERMINÉE")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("gathers several medals in one window, and names an abandoned session", () => {
    render(<MedalWonDialog awards={[{ id: "fork", from: null, to: "plastic" }, { id: "pin", from: "bronze", to: "silver" }]} themes={{}} record={{ ...record, status: "abandoned" }} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "2 médailles débloquées !" })).toHaveTextContent(/SÉANCE ABANDONNÉE/);
    expect(screen.getByText("Clouage")).toBeInTheDocument();
  });
});

it("keeps a puzzle open, with its hints, until it is answered", () => {
  openPuzzle("a");
  openPuzzle("a");
  keepPuzzleHints("a", 2);
  keepPuzzleHints("b", 2);
  expect(loadPuzzleState().open).toEqual([{ id: "a", hints: 2 }]);
  expect([seenPuzzleHints("a"), seenPuzzleHints("b")]).toEqual([2, 0]);
  recordPuzzleAttempt({ id: "a", rating: 1200, theme: "fork", setupUci: "" }, { ok: true, hints: 2, solutionShown: false, seconds: 5 });
  expect(loadPuzzleState().open).toBeUndefined();
});
