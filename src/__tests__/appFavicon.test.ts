import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appFaviconHref } from "../lib/appFavicon";
import { BOARD_KNIGHT, KNIGHT_EYE, KNIGHT_LIPS, KNIGHT_LIPS_WIDTH } from "../lib/boardPieces";
import { APP_THEME_OPTIONS } from "../lib/reviewSettings";

describe("appFaviconHref", () => {
  it("donne à chaque thème de l'application un favicon qui existe dans public/", () => {
    for (const option of APP_THEME_OPTIONS) {
      const href = appFaviconHref(option.value);
      expect(existsSync(`public${href}`), `${option.value} → ${href}`).toBe(true);
    }
  });

  it("garde un favicon distinct par thème", () => {
    const hrefs = APP_THEME_OPTIONS.map((option) => appFaviconHref(option.value));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("dessine dans chaque icône le même cavalier que l'échiquier et Galahad", () => {
    const icons = readdirSync("public").filter((file) => /^(favicon|tab-).*\.svg$/.test(file));
    expect(icons.length).toBeGreaterThan(0);
    for (const file of icons) {
      const svg = readFileSync(`public/${file}`, "utf8");
      for (const path of [BOARD_KNIGHT.shape.body, BOARD_KNIGHT.shape.shade, BOARD_KNIGHT.shape.shine, KNIGHT_EYE, KNIGHT_LIPS]) expect(svg.includes(path), `${file} : ${path.slice(0, 30)}`).toBe(true);
      const lips = svg.split("\n").find((line) => line.includes(KNIGHT_LIPS)) ?? "";
      expect(Number(lips.match(/stroke-width="([\d.]+)"/)?.[1]), `${file} : épaisseur de la bouche`).toBe(KNIGHT_LIPS_WIDTH);
    }
    const status = readFileSync("android/app/src/main/res/drawable/ic_stat_galahad.xml", "utf8");
    const [head] = BOARD_KNIGHT.shape.body.split("M6.5 29.5");
    expect(status.includes(`${head}${KNIGHT_EYE}`)).toBe(true);
  });
});
