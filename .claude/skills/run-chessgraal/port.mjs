// One port per working copy, so that a thread never drives the app served by another one.
// Run directly, prints the port: npx vite --port $(node .claude/skills/run-chessgraal/port.mjs) --strictPort
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const self = fileURLToPath(import.meta.url);
const root = resolve(dirname(self), "../../..").toLowerCase();

/** Stable for a given folder, between 5200 and 5899. */
export const devPort = 5200 + (createHash("sha1").update(root).digest().readUInt16BE(0) % 700);

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === self.toLowerCase()) console.log(devPort);
