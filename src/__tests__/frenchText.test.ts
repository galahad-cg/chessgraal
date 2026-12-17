import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseSync } from "vite";
import { hasEnglishLabel } from "../i18n/labels";

/** Accented letters and common words that English text does not use. */
const FRENCH = /[àâçéèêëîïôûùœ]|(?<![\p{L}\p{N}_.-])(?:aucune?|aux|avec|blancs|coups?|des|est|jouer|la|le|les|noirs|partie|pas|pour|sans|sont|ta|tes|ton|trait|une|voici|votre)(?![\p{L}\p{N}_=(-])/iu;

/** A lone lower-case word without accents (“coup”) is an identifier, not a text. */
const CODE_VALUE = /^[a-z-]+$/;
const IS_FRENCH = /inFrench\(\)|(?:language|getActiveLanguage\(\)) === ["']fr["']|^(?:french|isFrench|fr)$/;
const IS_NOT_FRENCH = /(?:language|getActiveLanguage\(\)) !== ["']fr["']|^!(?:inFrench\(\)|french|isFrench|fr)$/;
const FRENCH_NAME = /^fr(?:$|[A-Z_])|^FR_|_FR$|Fr$/;

type Node = { type: string; start: number; end: number; [key: string]: unknown };
const isNode = (value: unknown): value is Node => !!value && typeof value === "object" && typeof (value as Node).type === "string";

const textOf = (node: unknown): string => {
  if (!isNode(node)) return "";
  if (node.type === "TemplateElement") return (node.value as { cooked: string }).cooked;
  if (node.type === "TemplateLiteral") return (node.quasis as Node[]).map(textOf).join("…");
  return (node.type === "Literal" || node.type === "JSXText") && typeof node.value === "string" ? node.value : "";
};

/** The children that hold the French side of a translation. */
function frenchSide(node: Node, source: string): unknown[] {
  const name = (id: unknown) => (isNode(id) ? String(id.name ?? id.value) : "");
  const says = (pattern: RegExp, test: unknown) => isNode(test) && pattern.test(source.slice(test.start, test.end));
  if (node.type === "CallExpression" && /^(?:L|perLanguage)$/.test(name(node.callee))) return [(node.arguments as Node[])[0]];
  if (node.type === "ConditionalExpression" || node.type === "IfStatement") {
    if (says(IS_FRENCH, node.test)) return [node.consequent];
    if (says(IS_NOT_FRENCH, node.test)) return [node.alternate];
  }
  // `if (not French) return …;`: what follows in the block is the French side.
  if (node.type === "BlockStatement" || node.type === "Program") {
    const body = node.body as Node[];
    const guard = body.findIndex((one) => one.type === "IfStatement" && says(IS_NOT_FRENCH, one.test) && says(/\breturn\b/, one.consequent));
    return guard < 0 ? [] : body.slice(guard + 1);
  }
  if (node.type === "Property" && FRENCH_NAME.test(name(node.key))) return [node.value];
  if (node.type === "VariableDeclarator" && FRENCH_NAME.test(name(node.id))) return [node.init];
  // A `[fr, en]` pair.
  if (node.type === "ArrayExpression") {
    const [first, second, ...rest] = node.elements as Node[];
    if (!rest.length && textOf(second) && !FRENCH.test(textOf(second))) return [first];
  }
  return [];
}

/** French texts of a source that no English text stands beside. */
function untranslated(source: string, name = "sample.tsx"): string[] {
  const found: string[] = [];
  const visit = (node: Node) => {
    const text = (node.type === "TemplateLiteral" ? "" : textOf(node)).trim();
    if (text && FRENCH.test(text) && !CODE_VALUE.test(text) && !hasEnglishLabel(text)) found.push(text);
    const skipped = frenchSide(node, source);
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) if (isNode(child) && !skipped.includes(child)) visit(child);
    }
  };
  visit(parseSync(name, source).program as unknown as Node);
  return found;
}

/** French that may stay alone, by file: how many texts, and why. */
const KNOWN: Record<string, [count: number, why: string]> = {
  "src/components/LanguageChoice.tsx": [1, "the French half of the bilingual first screen"],
  "src/components/PositionCoach.tsx": [12, "rewrites the coach’s French sentences"],
  "src/components/SettingsView.tsx": [1, "a theme name compared before it is translated"],
  "src/components/training/exerciseHelpers.ts": [11, "question lists paired with English lists, and a French rewrite"],
  "src/components/training/rejectedMoveFeedback.ts": [1, "rewrites a French reply"],
  "src/components/training/useCandidateMoves.ts": [2, "paired with `turnEn`"],
  "src/i18n/index.ts": [1, "the language’s own name"],
  "src/lib/deflection.ts": [3, "motif labels and description stored with the analysis, worded from the type on screen"],
  "src/lib/diagnosticOpenings.ts": [3, "words searched in opening names"],
  "src/lib/glossary.ts": [6, "French term names, paired with `en`"],
  "src/lib/hints/core.ts": [5, "word lists paired with `…_EN` lists"],
  "src/lib/hints/question.ts": [1, "French argument of `counted(count, fr, en)`"],
  "src/lib/hints/reply.ts": [1, "pattern matching both languages"],
  "src/lib/openings.ts": [44, "French opening names, read in French only"],
  "src/lib/reviewSettings.ts": [2, "a theme name, translated by the settings screen"],
  "src/lib/samplePgn.ts": [1, "header of the sample game"],
  "src/lib/spokenSpelling.ts": [15, "read by the French voice only"],
  "src/lib/tactical.ts": [39, "motif labels and descriptions stored with the analysis, worded from the type on screen"],
  "src/lib/tacticalExtra.ts": [16, "motif labels and descriptions stored with the analysis, worded from the type on screen"],
  "src/lib/traps.ts": [95, "translated by trapsEn.ts"],
  "src/lib/trapsEn.ts": [2, "“Légal” is a name"],
};

/** Files written in French as a whole. */
const FRENCH_FILES = ["src/i18n/fr.ts", "src/i18n/labels.ts", "src/lib/openingNamesFr.ts"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    // `dev` holds the galleries, which are not part of the app.
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "dev" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });
}

describe("French text left in the code", () => {
  it("spots a French text without its English, and lets translations through", () => {
    expect(untranslated('const a = "Impossible de rejouer le coup";')).toEqual(["Impossible de rejouer le coup"]);
    expect(untranslated("<p title={`Coup ${san}`}>Trait aux Blancs</p>")).toEqual(["Coup", "Trait aux Blancs"]);
    expect(untranslated('L("Échec.", "Check."); const b = { fr: "Échec", en: "Check" }; const c = ["une fourchette", "a fork"];')).toEqual([]);
    expect(untranslated('if (getActiveLanguage() !== "fr") return "Check"; return "Échec";')).toEqual([]);
    expect(untranslated('const tab: "coup" = inFrench() ? "Échec" : "Check";')).toEqual([]);
  });

  // A new one: give it its English (`L(fr, en)`, or `t()`). If the count goes down, or the French is translated elsewhere, update KNOWN.
  it("every French text has its English", () => {
    const changed: Record<string, string[]> = {};
    for (const path of sourceFiles(join(process.cwd(), "src"))) {
      const name = relative(process.cwd(), path).replaceAll("\\", "/");
      if (FRENCH_FILES.includes(name)) continue;
      const found = untranslated(readFileSync(path, "utf8"), name);
      if (found.length !== (KNOWN[name]?.[0] ?? 0)) changed[`${name}: ${found.length}`] = found;
    }
    expect(changed).toEqual({});
    // It parses every source file: well over the default 5 s when the whole suite runs on a busy machine.
  }, 30_000);
});
