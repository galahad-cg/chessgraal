import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/** What computes the facts kept by `src/lib/moveFacts.ts`, and what corrects the analyses they are read from. */
const ENTRIES = ["tacticThemes.ts", "recurringFlaw.ts", "analysisStore.ts"];

/** Source files these computations depend on, translations aside (the facts are identifiers, never sentences). */
export function moveFactsSources(root: string): string[] {
  const files = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    for (const [, path] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
      const base = join(dirname(file), path);
      const found = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((candidate) => existsSync(candidate));
      if (found && !/[\\/]i18n[\\/]/.test(found)) visit(found);
    }
  };
  for (const entry of ENTRIES) visit(join(root, "src/lib", entry));
  return [...files].sort();
}

/** Changes as soon as this code or chess.js does: facts computed by an older version are then thrown away. */
export function moveFactsVersion(root: string): string {
  const hash = createHash("sha256");
  for (const file of [...moveFactsSources(root), createRequire(import.meta.url).resolve("chess.js")]) {
    // Same fingerprint whatever the line endings of the working copy.
    hash.update(readFileSync(file, "utf8").replace(/\r\n/g, "\n"));
  }
  return hash.digest("hex").slice(0, 16);
}
