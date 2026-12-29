// Generates the “white Galahad” favicons (public/favicon-*-white.svg) from the black favicons: same template, theme's tile and eye,
// white knight tinted according to the theme. To rerun if a black favicon changes.
import { readFile, writeFile } from "node:fs/promises";

// Whites tinted like the blacks: cold steel (Tokyo, like the board's white pieces), warm ivory (Sienne), neutral grey-white (Brocéliande).
const STEEL = { fill: "#93aec5", rim: "#e9f3fa", shine: "#ffffff", shade: "#4e6b86" };
const IVORY = { fill: "#d9cbb6", rim: "#f6eee2", shine: "#ffffff", shade: "#8e7a64" };
const GREY = { fill: "#c9c7c0", rim: "#f1f0ec", shine: "#ffffff", shade: "#7d7a72" };
// Light themes: a deeper body, as in their --pc-w-fill, so that the white lines (mouth, brow) read.
const IVORY_LIGHT = { ...IVORY, fill: "#cdbda3" };
const GREY_LIGHT = { ...GREY, fill: "#bdbbb4" };
// White variant: same contrast ratios as the black — mane barely darker than the background, soft highlight, sharp inner lines; eye in the same accent colour (slightly darker outline).
const lighten = (hex, k) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("");
const lum = (hex) => { const c = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Darkens a colour (hue kept) until it reaches the wanted contrast with the background: on white, the eye and lines must stand out as much as on black.
const darkenToRatio = (hex, bg, target) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2; ratio(darken(hex, k), bg) >= target ? (lo = k) : (hi = k); } return darken(hex, lo); };
const darken = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
// Black knight tints per favicon (see 01-base-themes.css, --pc-b-*).
const BLACK = {
  "favicon": { fill: "#1a212b", rim: "#8fb4d6", shine: "#5c6f86", shade: "#12171f", eye: ["#7aa2f7", "#2c4a8f"], white: STEEL },
  "favicon-sienne": { fill: "#261f1a", rim: "#d2c5b3", shine: "#6e6256", shade: "#1b1511", eye: ["#d98a4e", "#7a4417"], white: IVORY },
  "favicon-light": { fill: "#261f1a", rim: "#d2c5b3", shine: "#6e6256", shade: "#1b1511", eye: ["#c2531a", "#7a2f0a"], white: IVORY_LIGHT },
  "favicon-broceliande": { fill: "#21221f", rim: "#c4c2bc", shine: "#66645f", shade: "#171815", eye: ["#81b64c", "#3f5f1f"], white: GREY },
  "favicon-broceliande-clair": { fill: "#21221f", rim: "#c4c2bc", shine: "#66645f", shade: "#171815", eye: ["#4f7a26", "#2b4515"], white: GREY_LIGHT },
};
// Eye / background contrast of the white knight (1.7 by default); light Sienne and light Brocéliande: lighter eye.
const EYE_RATIO = { "favicon-light": 1.4, "favicon-broceliande-clair": 1.4 };
// Extra lightening of the eye (beyond the black's accent colour): light Sienne and light Brocéliande.
const EYE_LIGHTEN = { "favicon-light": 0.18, "favicon-broceliande-clair": 0.18 };
for (const [name, { white: WHITE, eye, ...black }] of Object.entries(BLACK)) {
  let svg = (await readFile(`public/${name}.svg`)).toString();
  const swap = (from, to, check) => {
    if (!svg.includes(check ?? from)) throw new Error(`${name} : ${from} introuvable`);
    svg = svg.replace(from, to);
  };
  swap(`fill="${black.fill}"/>`, `fill="${WHITE.fill}"/>`);
  swap(`stroke="${black.rim}" stroke-width="1.1"`, `stroke="${WHITE.rim}" stroke-width="1.1"`);
  swap(`fill="${black.shade}"/>`, `fill="${darken(WHITE.fill, 0.9)}"/>`);
  swap(`fill="${black.shine}"/>`, `fill="${lighten(WHITE.fill, 0.7)}"/>`);
  swap(`stroke="${black.rim}" stroke-width=".8"`, `stroke="${lighten(WHITE.fill, 0.85)}" stroke-width=".8"`);
  swap(`stroke="${black.rim}" stroke-width=".4"`, `stroke="${lighten(WHITE.fill, 0.85)}" stroke-width=".4"`);
  const baseEye = darkenToRatio(eye[0], WHITE.fill, EYE_RATIO[name] ?? 1.7);
  const whiteEye = EYE_LIGHTEN[name] ? lighten(baseEye, EYE_LIGHTEN[name]) : baseEye;
  swap(`fill="${eye[0]}" stroke="${eye[1]}" stroke-width=".35"`, `fill="${whiteEye}" stroke="${darken(whiteEye, 0.9)}" stroke-width=".5"`);
  await writeFile(`public/${name}-white.svg`, svg);
}
