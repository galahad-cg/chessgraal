import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appFaviconHref } from "../lib/appFavicon";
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
});
