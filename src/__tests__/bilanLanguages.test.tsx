import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import AccuracyTrend from "../components/training/AccuracyTrend";
import EndgameStats from "../components/training/EndgameStats";
import FlawStats from "../components/training/FlawStats";
import MotifStats from "../components/training/MotifStats";
import OpeningStats from "../components/training/OpeningStats";
import PlayerPrompt from "../components/training/PlayerPrompt";
import RepertoireTrainer from "../components/training/RepertoireTrainer";
import ThemeExercises from "../components/training/ThemeExercises";

afterEach(() => setActiveLanguage("fr"));

/** An untranslated key would be displayed as it is (« opening.title »): we look for this pattern in the rendered text. */
const rawKey = /\b(?:stat|opening|endgame|motif|principle|flaw|prompt|dx|rep|thx|acc|phase|themeTrend|threat|fmt|trend)\.[a-zA-Z]+\b/;

const opening = { opening: "Italian Game", color: "w" as const, games: 3, wins: 2, draws: 0, losses: 1, scorePct: 67, openingErrorsPerGame: 1.5, openingLossPawns: 0.8, toWork: true, keys: [] };

function panels() {
  return [
    <OpeningStats key="o" stats={[opening] as never} training={{ stat: opening, positions: 4, onTrain: () => undefined } as never} />,
    <EndgameStats key="e" stats={[{ type: "rook", label: "Finale de tours", games: 2, errorsPerGame: 1, lossPawns: 0.9, keys: [] }] as never} />,
    <MotifStats key="m" faults={4} missed={[{ id: "fork", label: "Fourchette", count: 2 }] as never} offered={[]} />,
    <FlawStats key="f" stats={[{ label: "Pièce en prise", advice: "Vérifie.", games: 2 }]} total={3} positions={2} onTrain={() => undefined} />,
    <PlayerPrompt key="pp" players={["Alex"]} onSave={() => undefined} />,
    <RepertoireTrainer key="r" lines={[]} busy={false} onStart={() => undefined} />,
    <ThemeExercises key="t" items={[]} levelOf={() => 1} busy={false} onStart={() => undefined} onOpen={() => undefined} />,
    <AccuracyTrend key="a" trend={null} />,
  ];
}

describe("panneaux du Bilan", () => {
  it("n'affichent aucune clé brute en anglais", () => {
    setActiveLanguage("en");
    for (const panel of panels()) {
      const { container, unmount } = render(panel);
      expect(container.textContent ?? "").not.toMatch(rawKey);
      unmount();
    }
  });

  it("affichent l'anglais puis le français selon la langue active", () => {
    setActiveLanguage("en");
    const english = render(<OpeningStats stats={[opening] as never} />);
    expect(english.getByText("My openings")).toBeInTheDocument();
    expect(english.getByText("2W 0D 1L", { exact: false })).toBeInTheDocument();
    english.unmount();
    setActiveLanguage("fr");
    const french = render(<OpeningStats stats={[opening] as never} />);
    expect(french.getByText("Mes ouvertures")).toBeInTheDocument();
    expect(french.getByText("2V 0N 1D", { exact: false })).toBeInTheDocument();
  });
});
