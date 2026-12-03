/**
 * Favicon: the black knight in the colours of the active theme's pieces.
 * `favicon.svg` = Tokyo, `favicon-light.svg` = Light Sienna; the other themes have `favicon-<theme>.svg`.
 * index.html repeats this mapping (the theme is set there before React).
 */
export function appFaviconHref(theme: string): string {
  if (theme === "tokyo") return "/favicon.svg";
  if (theme === "clair") return "/favicon-light.svg";
  return `/favicon-${theme}.svg`;
}
