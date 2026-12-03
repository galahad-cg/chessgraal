// Generates the Android launcher icons (mipmap-*) from public/favicon-light.svg.
// To rerun if the favicon changes: node scripts/make-android-icons.mjs (Playwright's Chromium required).
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";

// Background identical to the light favicon's tile (radial gradient); the hairline is not reused, the launcher's mask cuts out the shape.
const gradient = (size) => `radial-gradient(circle ${Math.round(size * 0.75)}px at 50% 38%, #efdccc 0%, #e5bda3 78%)`;
// The favicon already reduces the knight to 86%: we go back to the full outline to keep the launcher icons' proportions.
const svg = (await readFile("public/favicon-light.svg")).toString().replace('<g transform="translate(16 16) scale(.86) translate(-16 -16) translate(.2 -.65)">', '<g transform="translate(.2 -.65)">');
const url = (source) => `data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}`;
// Classic icon: tile + knight reduced to 86% (equal margins, the base no longer touches the hairline).
const full = url(svg.replace('<g transform="translate(.2 -.65)">', '<g transform="translate(16 16) scale(.86) translate(-16 -16) translate(.2 -.65)">'));
const knight = url(svg.replace(/<rect[^>]*fill="url\(#d\)"[^>]*\/>/, "")); // cavalier seul, fond transparent
// Densities: classic launcher size (dp × factor); the adaptive icon is a 108 dp canvas.
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(file, size, body) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent;display:grid;place-items:center;width:${size}px;height:${size}px;overflow:hidden">${body}</body>`);
  await writeFile(`android/app/src/main/res/${file}`, await page.screenshot({ type: "png", omitBackground: true }));
}
for (const [density, factor] of Object.entries(densities)) {
  const legacy = 48 * factor;
  const adaptive = 108 * factor;
  await render(`mipmap-${density}/ic_launcher.png`, legacy, `<img src="${full}" style="width:${legacy}px;height:${legacy}px">`);
  await render(`mipmap-${density}/ic_launcher_round.png`, legacy, `<div style="width:${legacy}px;height:${legacy}px;border-radius:50%;background:${gradient(legacy)};display:grid;place-items:center"><img src="${knight}" style="width:${Math.round(legacy * 0.86)}px;height:${Math.round(legacy * 0.86)}px"></div>`);
  await render(`mipmap-${density}/ic_launcher_bg.png`, adaptive, `<div style="width:${adaptive}px;height:${adaptive}px;background:${gradient(adaptive)}"></div>`);
  // Safe zone of adaptive icons: the central 66 dp out of 108; the knight (≈ 64% of the favicon) fits there at 74% of the canvas.
  await render(`mipmap-${density}/ic_launcher_foreground.png`, adaptive, `<img src="${knight}" style="width:${Math.round(adaptive * 0.74)}px;height:${Math.round(adaptive * 0.74)}px">`);
}
// Large notification icon (res/drawable-nodpi): black Galahad of the dark Sienne theme, dark disc ringed in amber, taken from public/favicon-sienne.svg.
const sienne = (await readFile("public/favicon-sienne.svg")).toString().replace(/<rect[^>]*\/>/, "");
await render("drawable-nodpi/ic_large_galahad.png", 256, `<div style="box-sizing:border-box;width:256px;height:256px;border-radius:50%;border:9px solid #d98a4e;background:radial-gradient(circle at 50% 40%, #2e2621, #1f1a17 75%);display:grid;place-items:center"><img src="${url(sienne)}" style="width:196px;height:196px"></div>`);
await browser.close();
