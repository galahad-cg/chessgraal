import { describe, expect, it } from "vitest";
import { MAX_NOTE_LENGTH, emptyNotes, noteAt, noteCount, noteSearchText, notedPlies, parseNotes, setNote } from "../lib/personalNotes";

describe("notes personnelles", () => {
  it("écrit, relit et efface une note ; une partie sans note disparaît", () => {
    let state = setNote(emptyNotes(), "g1", 12, "  Ici je devais roquer  ");
    state = setNote(state, "g1", 0, "Partie à revoir");
    expect(noteAt(state, "g1", 12)).toBe("Ici je devais roquer");
    expect(noteAt(state, null, 12)).toBe("");
    expect([...notedPlies(state, "g1")]).toEqual([12]);
    expect(noteCount(state, "g1")).toBe(2);
    state = setNote(state, "g1", 12, "");
    state = setNote(state, "g1", 0, "   ");
    expect(state.games).toEqual({});
  });

  it("borne la longueur et ignore un stockage mal formé", () => {
    expect(noteAt(setNote(emptyNotes(), "g", 1, "x".repeat(MAX_NOTE_LENGTH + 50)), "g", 1)).toHaveLength(MAX_NOTE_LENGTH);
    expect(parseNotes({ version: 2, games: {} })).toEqual(emptyNotes());
    const parsed = parseNotes({ version: 1, games: { a: { plies: { 3: "ok", x: "non", 4: 5, 5: " " } }, b: null } });
    expect(parsed.games).toEqual({ a: { plies: { 3: "ok" }, updatedAt: "" } });
  });
  it("rassemble les notes de la partie et des coups en minuscules pour la recherche", () => {
    let state = setNote(emptyNotes(), "g1", 0, "Partie à Revoir");
    state = setNote(state, "g1", 12, "Je devais ROQUER");
    expect(noteSearchText(state, "g1")).toContain("roquer");
    expect(noteSearchText(state, "g1")).toContain("partie à revoir");
    expect(noteSearchText(state, "autre")).toBe("");
  });

});
