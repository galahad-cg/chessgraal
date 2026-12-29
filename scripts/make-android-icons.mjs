// Generates the Android launcher icons (mipmap-*): the same Sienne knight as the PWA icons (scripts/make-icons.mjs) on an amber background, so the APK and the installed PWA can be told apart on a phone.
// To rerun if the favicon changes: node scripts/make-android-icons.mjs (Playwright's Chromium required).
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";

// Amber background (Sienne accent colour) instead of the PWA's dark one; the launcher's mask cuts out the shape.
const BACKGROUND = "#d98a4e";
const url = (source) => `data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}`;
const siennSvg = (await readFile("public/favicon-sienne.svg")).toString();
const full = url(siennSvg.replace(/(<rect[^>]*)fill="#1f1a17" stroke="#5a4c40"/, `$1fill="${BACKGROUND}" stroke="#a8602d"`)); // classic icon: rounded tile + hairline + knight
const knight = url(siennSvg.replace(/<rect[^>]*\/>/, "")); // knight alone, transparent background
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
  await render(`mipmap-${density}/ic_launcher_round.png`, legacy, `<div style="width:${legacy}px;height:${legacy}px;border-radius:50%;background:${BACKGROUND};display:grid;place-items:center"><img src="${knight}" style="width:${Math.round(legacy * 0.8)}px;height:${Math.round(legacy * 0.8)}px"></div>`);
  await render(`mipmap-${density}/ic_launcher_bg.png`, adaptive, `<div style="width:${adaptive}px;height:${adaptive}px;background:${BACKGROUND}"></div>`);
  // Safe zone of adaptive icons: the central 66 dp out of 108; same 74% scale as the PWA maskable icon.
  await render(`mipmap-${density}/ic_launcher_foreground.png`, adaptive, `<img src="${knight}" style="width:${Math.round(adaptive * 0.74)}px;height:${Math.round(adaptive * 0.74)}px">`);
}
// Large notification icon (res/drawable-nodpi): black Galahad of the dark Sienne theme, dark disc ringed in amber, taken from public/favicon-sienne.svg.
const sienne = siennSvg.replace(/<rect[^>]*\/>/, "");
await render("drawable-nodpi/ic_large_galahad.png", 256, `<div style="box-sizing:border-box;width:256px;height:256px;border-radius:50%;border:9px solid #d98a4e;background:radial-gradient(circle at 50% 40%, #2e2621, #1f1a17 75%);display:grid;place-items:center"><img src="${url(sienne)}" style="width:196px;height:196px"></div>`);
// Launch screen (styles.xml): the knight alone on a 288 dp canvas at the densest screen, inside the central 192 dp disc that Android keeps.
await render("drawable-nodpi/ic_splash_galahad.png", 1152, `<img src="${url(sienne)}" style="width:783px;height:783px">`);
await browser.close();
