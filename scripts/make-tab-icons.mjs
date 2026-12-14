// Generates the browser tab icons (public/tab-<theme>.svg): Galahad's medallion (engraved plate, raised rim, graduated
// ring, drop shadow) around a close-up of the knight's head, taken from the knight of the theme's favicon. The favicon*.svg files stay the source
// of the installed app's icons. To rerun if a black favicon or the avatar's medallion changes: node scripts/make-tab-icons.mjs
import { readFile, writeFile } from "node:fs/promises";

// Surface and accent of each theme (--c-surf, --c-acc in src/styles/01-base-themes.css).
const THEMES = {
  sienne: { source: "favicon-sienne", surf: "#261f1b", accent: "#d98a4e" },
  clair: { source: "favicon-light", surf: "#faf6ee", accent: "#c2531a", light: true },
  broceliande: { source: "favicon-broceliande", surf: "#2b2926", accent: "#7ba557" },
  "broceliande-clair": { source: "favicon-broceliande-clair", surf: "#f7f6f1", accent: "#577a37", light: true },
  tokyo: { source: "favicon", surf: "#1a1b26", accent: "#7aa2f7" },
};

/** CSS `color-mix(in srgb, a share%, b)`. */
const mix = (a, b, share) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, "0")).join("");

// The --av-* values of the avatar (src/styles/08-polish-overrides.css and the fallbacks of RobotFrame).
const medallion = ({ surf, light }) => light
  ? { plate1: mix(surf, "#fff6dc", 0.3), plate2: mix(surf, "#8a6a38", 0.15), ring: "#4f381b", ringOut: "#fff6e0", hi: ["#d9c08a", 1], lo: ["#5a4020", 1], shadow: ["#4a3416", 0.26] }
  : { plate1: mix(surf, "#ffffff", 0.84), plate2: mix(surf, "#000000", 0.4), ring: "#e6d8bd", ringOut: "#000000", hi: ["#ffffff", 0.7], lo: ["#000000", 0.7], shadow: ["#000000", 0.5] };

for (const [theme, { source, accent, ...rest }] of Object.entries(THEMES)) {
  const favicon = (await readFile(`public/${source}.svg`)).toString();
  const paths = favicon.match(/<path[^>]*\/>/g);
  const body = paths?.[0].match(/ d="([^"]+)"/)?.[1];
  if (!paths || !body) throw new Error(`public/${source}.svg: knight not found`);
  const m = medallion(rest);
  const graduations = `r="14" stroke-dasharray="5 2.4 1.5 2.4"`;
  // Close-up: the head fills the disc and the base leaves it, so that the knight reads at 16 px.
  const knight = (inner) => `<g transform="translate(16 16) scale(1.06) translate(-15.6 -15.2)">${inner}</g>`;
  await writeFile(`public/tab-${theme}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <defs>
    <radialGradient id="plate" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${m.plate1}"/><stop offset="1" stop-color="${m.plate2}"/></radialGradient>
    <linearGradient id="bevel" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="${m.hi[0]}" stop-opacity="${m.hi[1]}"/><stop offset=".5" stop-color="${m.hi[0]}" stop-opacity="0"/><stop offset="1" stop-color="${m.lo[0]}" stop-opacity="${m.lo[1]}"/></linearGradient>
    <clipPath id="disc"><circle cx="16" cy="16" r="13.3"/></clipPath>
  </defs>
  <circle cx="16" cy="16" r="15.5" fill="url(#plate)"/>
  <circle cx="16" cy="16" r="15.1" stroke="url(#bevel)"/>
  <circle cx="16" cy="16" ${graduations} stroke="${m.ringOut}" stroke-opacity=".55" stroke-width="1.4"/>
  <circle cx="16" cy="16" ${graduations} stroke="${m.ring}" stroke-width=".6"/>
  <g clip-path="url(#disc)">${knight(`<path d="${body}" fill="${m.shadow[0]}" opacity="${m.shadow[1]}" transform="translate(2 2.4)"/>`)}</g>
  <g clip-path="url(#disc)">${knight(paths.join("\n    "))}</g>
  <circle cx="16" cy="16" r="15.6" stroke="${accent}" stroke-opacity=".6" stroke-width=".8"/>
</svg>
`);
}
console.log(`public/tab-{${Object.keys(THEMES).join(",")}}.svg`);
