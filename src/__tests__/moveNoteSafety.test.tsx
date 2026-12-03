import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { act } from "react";
import MoveNote from "../components/review/MoveNote";
import { writeNote } from "../hooks/usePersonalNotes";
import { MAX_NOTE_LENGTH, emptyNotes, noteAt, noteCount, parseNotes, setNote } from "../lib/personalNotes";

const HOSTILE = [
  `<script>window.__xss = 1</script>`,
  `<img src=x onerror="window.__xss = 2">`,
  `<a href="javascript:window.__xss = 3">clic</a>`,
  `<svg onload="window.__xss = 4"></svg>`,
].join("\n");

describe("note personnelle : le texte saisi reste du texte", () => {
  afterEach(() => { cleanup(); delete (window as unknown as { __xss?: number }).__xss; });

  it("du HTML dans une note s'affiche tel quel, sans créer d'élément ni exécuter de code", () => {
    act(() => { writeNote("xss-game", 5, HOSTILE); });
    const { container } = render(<MoveNote gameId="xss-game" ply={5} label="Ma note" />);
    const paragraph = container.querySelector(".move-note p") as HTMLElement;
    expect(paragraph.textContent).toBe(HOSTILE);
    expect(container.querySelector("script, img, svg:not([aria-hidden]), a")).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    expect(screen.getByText("Modifier", { exact: false })).toBeTruthy();
  });

  it("le stockage altéré à la main est borné et filtré, sans lever d'erreur", () => {
    const parsed = parseNotes(JSON.parse(JSON.stringify({ version: 1, games: { g: { plies: { 1: HOSTILE + "y".repeat(MAX_NOTE_LENGTH), "1; DROP": "non", "__proto__": "non", 2: { html: "<b>" } } } } })));
    expect(Object.keys(parsed.games.g.plies)).toEqual(["1"]);
    expect(parsed.games.g.plies["1"]).toHaveLength(MAX_NOTE_LENGTH);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("un identifiant de partie hostile ne touche pas au prototype commun", () => {
    const state = setNote(emptyNotes(), "__proto__", 1, "x");
    expect(({} as Record<string, unknown>).plies).toBeUndefined();
    expect(noteAt(state, "constructor", 1)).toBe("");
    expect(noteCount(state, "toString")).toBe(0);
    expect(noteAt(setNote(emptyNotes(), "constructor", 2, "ok"), "constructor", 2)).toBe("ok");
  });
});
