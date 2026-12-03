import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import SessionSummaryDialog from "../components/training/SessionSummaryDialog";
import CoachSays from "../components/training/CoachSays";
import SessionCelebration from "../components/training/SessionCelebration";
import type { SessionRecord } from "../components/training/trainingSessions";

afterEach(() => { cleanup(); setActiveLanguage("fr"); });

/** Accents and French function words never appear in the English texts. */
const FRENCH = /[éèêàùçôîâœ]|\b(tu|ton|ta|tes|le|la|les|des|une|est|pas|pour|dans|séance|bravo)\b/i;
const base: SessionRecord = { id: "s", startedAt: "2026-11-19T10:00:00Z", completedAt: "2026-11-19T10:01:00Z", status: "completed", planned: 5, completed: 5, attempts: 6, successes: 5, durationSeconds: 130 };

describe("Fin de séance en anglais", () => {
  it("n'affiche aucun mot français, quel que soit le résultat", () => {
    setActiveLanguage("en");
    const variants: SessionRecord[] = [base, { ...base, successes: 6 }, { ...base, successes: 0 }, { ...base, status: "abandoned" as never, completed: 2 }];
    for (const record of variants) {
      const { container, unmount } = render(<SessionSummaryDialog record={record} onClose={() => {}} />);
      const text = `${container.textContent} ${[...container.querySelectorAll("[aria-label],[title]")].map((el) => `${el.getAttribute("aria-label")} ${el.getAttribute("title")}`).join(" ")}`;
      expect(text.length).toBeGreaterThan(20);
      expect(text).not.toMatch(FRENCH);
      unmount();
      const celebration = render(<SessionCelebration attempts={record.attempts} successes={record.successes} />);
      expect(celebration.container.textContent ?? "").not.toMatch(FRENCH);
      celebration.unmount();
    }
    for (const solved of [true, false]) {
      const { container, unmount } = render(<SessionSummaryDialog record={base} daily={{ solved }} onClose={() => {}} />);
      expect(container.textContent).not.toMatch(FRENCH);
      unmount();
    }
  });
});

describe("Commentaire de Galahad dans les ateliers", () => {
  it("étiquette la bulle dans la langue active", () => {
    setActiveLanguage("en");
    const { getByRole, unmount } = render(<CoachSays text="Play the next move." />);
    expect(getByRole("log").getAttribute("aria-label")).toBe("Galahad’s commentary");
    unmount();
    setActiveLanguage("fr");
    expect(render(<CoachSays text="Joue le coup suivant." />).getByRole("log").getAttribute("aria-label")).toBe("Commentaire de Galahad");
  });
});
