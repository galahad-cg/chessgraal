import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const { icons } = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as { icons: { src: string }[] };

describe("manifest icons", () => {
  // Without a new address, an installed app keeps its old icon forever: rerun `node scripts/make-icons.mjs`.
  it.each(icons)("the address of $src carries the fingerprint of its image", ({ src }) => {
    const [path, version] = src.split("?v=");
    const fingerprint = createHash("sha256").update(readFileSync(`public${path}`)).digest("hex").slice(0, 8);
    expect(version).toBe(fingerprint);
  });
});
