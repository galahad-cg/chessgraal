// Generates the installable app's PNG icons (public/icons) and public/favicon.ico from public/favicon-sienne.svg
// (public/tab-sienne.svg for the icons a computer shows: the knight alone, no tile, as in the browser tab).
// To rerun if the favicon changes: node scripts/make-icons.mjs (Playwright's Chromium required).
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

// Full-bleed background (the tile’s colour, no rounded frame or hairline): the launcher or the OS mask cuts the shape, so a frame drawn in the icon would show up inside it.
const BACKGROUND = "#1f1a17";
const svg = (await readFile("public/favicon-sienne.svg")).toString().replace(/<rect[^>]*\/>/, ""); // knight alone
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
// `scale`: size of the knight drawing relative to the square (the knight itself fills ≈ 70% of it); “maskable” icons keep the safe zone because Android crops them.
const icons = [
  { file: "icon-192.png", size: 192, scale: 0.88 },
  { file: "icon-512.png", size: 512, scale: 0.88 },
  { file: "icon-maskable-512.png", size: 512, scale: 0.74 },
  { file: "apple-touch-icon.png", size: 180, scale: 0.88 },
];

await mkdir("public/icons", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, scale) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:${BACKGROUND};display:grid;place-items:center;width:${size}px;height:${size}px"><img src="${dataUrl}" style="width:${Math.round(size * scale)}px;height:${Math.round(size * scale)}px"></body>`,
  );
  return page.screenshot({ type: "png" });
}
for (const { file, size, scale } of icons) await writeFile(`public/icons/${file}`, await render(size, scale));

// public/favicon.ico, asked for by crawlers and browsers without reading the page: a directory of PNG images, one per size.
const sizes = [16, 32, 48, 96];
const images = [];
for (const size of sizes) images.push(await render(size, 0.88));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const entry = 6 + 16 * i;
  header.writeUInt8(size, entry); // width
  header.writeUInt8(size, entry + 1); // height
  header.writeUInt16LE(1, entry + 4); // colour planes
  header.writeUInt16LE(32, entry + 6); // bits per pixel
  header.writeUInt32LE(images[i].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += images[i].length;
});
await writeFile("public/favicon.ico", Buffer.concat([header, ...images]));
// The manifest's “any” icons, taken by a computer for its taskbar and menus: transparent, the knight fills the square.
const knight = await readFile("public/tab-sienne.svg");
for (const size of [192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><img src="data:image/svg+xml;base64,${knight.toString("base64")}" style="display:block;width:${size}px;height:${size}px"></body>`);
  await writeFile(`public/icons/app-${size}.png`, await page.screenshot({ type: "png", omitBackground: true }));
}
await browser.close();

// An installed app only takes a new icon when its address changes in the manifest (Chrome never downloads a known address again):
// each address carries a fingerprint of its image. src/__tests__/manifestIcons.test.ts checks it.
const manifestFile = "public/manifest.webmanifest";
let manifest = await readFile(manifestFile, "utf8");
for (const { src } of JSON.parse(manifest).icons) {
  const [path] = src.split("?");
  const fingerprint = createHash("sha256").update(await readFile(`public${path}`)).digest("hex").slice(0, 8);
  manifest = manifest.replace(`"${src}"`, `"${path}?v=${fingerprint}"`);
}
await writeFile(manifestFile, manifest);
