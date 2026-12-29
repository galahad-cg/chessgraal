// Generates the browser tab icons (public/tab-<theme>.svg): the knight of the theme's favicon without its tile, as large as
// the canvas, so that it reads at 16 px. The favicon*.svg files stay the source of the installed app's icons.
// To rerun if a black favicon changes: node scripts/make-tab-icons.mjs
import { readFile, writeFile } from "node:fs/promises";

// Theme -> the black favicon it takes its knight from.
const THEMES = {
  sienne: "favicon-sienne",
  clair: "favicon-light",
  broceliande: "favicon-broceliande",
  "broceliande-clair": "favicon-broceliande-clair",
  tokyo: "favicon",
};

for (const [theme, source] of Object.entries(THEMES)) {
  const paths = (await readFile(`public/${source}.svg`)).toString().match(/<path[^>]*\/>/g);
  if (!paths) throw new Error(`public/${source}.svg: knight not found`);
  await writeFile(`public/tab-${theme}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <g transform="translate(16 16) scale(1.25 1.12) translate(-16 -16.45)">
    ${paths.join("\n    ")}
  </g>
</svg>
`);
}
console.log(`public/tab-{${Object.keys(THEMES).join(",")}}.svg`);
