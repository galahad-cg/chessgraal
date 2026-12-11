import { createLucideIcon } from "lucide-react";

/** A bear trap, its jaws closed on their teeth: the library has no trap icon. Drawn like the others (24 grid, 2 px round stroke), same props. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M2 20h20", key: "base" }],
  ["path", { d: "M3 20c0-6 4-10 9-10", key: "left" }],
  ["path", { d: "M21 20c0-6-4-10-9-10", key: "right" }],
  ["path", { d: "M5 13l2.5 2.5L10 12l2 4 2-4 2.5 3.5L19 13", key: "teeth" }],
]);

export default TrapIcon;
