import { readStoredJson } from "../lib/storageSafety";
import { loadLibrary } from "../lib/library";

beforeEach(() => localStorage.clear());

describe("readStoredJson", () => {
  it("renvoie le repli si la clé est absente", () => {
    expect(readStoredJson("k", [])).toEqual([]);
    expect(localStorage.getItem("k-corrupt")).toBeNull();
  });

  it("parse un JSON valide", () => {
    localStorage.setItem("k", '{"a":1}');
    expect(readStoredJson("k", null)).toEqual({ a: 1 });
  });

  it("garde une copie du JSON illisible, sans écraser une copie précédente", () => {
    localStorage.setItem("k", "{cassé");
    expect(readStoredJson("k", [])).toEqual([]);
    expect(localStorage.getItem("k-corrupt")).toBe("{cassé");
    localStorage.setItem("k", "{autre");
    readStoredJson("k", []);
    expect(localStorage.getItem("k-corrupt")).toBe("{cassé");
  });

  it("la bibliothèque corrompue est sauvegardée avant d'être traitée comme vide", () => {
    localStorage.setItem("chessgraal-library", "[{");
    expect(loadLibrary()).toEqual([]);
    expect(localStorage.getItem("chessgraal-library-corrupt")).toBe("[{");
  });
});
