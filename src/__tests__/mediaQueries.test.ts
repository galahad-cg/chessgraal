import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { MOBILE_QUERY } from "../lib/mobile";

const SRC = join(__dirname, "..");
const MEDIA = join(SRC, "styles", "media.css");

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? cssFiles(path) : path.endsWith(".css") ? [path] : [];
  });
}

/** The named media queries of media.css, each with the names it uses replaced. */
function customMedia(): Map<string, string> {
  const named = new Map<string, string>();
  for (const [, name, query] of readFileSync(MEDIA, "utf8").matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]+);/g)) {
    named.set(name, query.replace(/\((--[\w-]+)\)/g, (_, used: string) => named.get(used) ?? `(${used})`).trim());
  }
  return named;
}

describe("named media queries", () => {
  it("the phone view of the code is the styles' --phone", () => {
    expect(customMedia().get("--phone")).toBe(MOBILE_QUERY);
  });

  it("every CSS file that uses a name imports media.css, and none spells the phone or desktop query out", () => {
    const names = [...customMedia().keys()];
    const problems: string[] = [];
    for (const file of cssFiles(SRC).filter((path) => path !== MEDIA)) {
      const css = readFileSync(file, "utf8");
      const rel = relative(SRC, file);
      if (names.some((name) => css.includes(`(${name})`)) && !/@import\s+["'][^"']*media\.css["']/.test(css)) problems.push(`${rel}: no @import of media.css`);
      if (/999\.98px|min-width:\s*901px\)\s*and\s*\(pointer:\s*fine\)/.test(css)) problems.push(`${rel}: spells out a named query`);
    }
    expect(problems).toEqual([]);
  });
});
