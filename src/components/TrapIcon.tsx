import { createLucideIcon } from "lucide-react";

/** A bear trap set open: two toothed jaws on a pivot, on a base plate. The library has no trap icon, so it is drawn like the others (24 grid, 2 px round stroke) and takes the same props. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M5 21h14", key: "base" }],
  ["circle", { cx: "12", cy: "18", r: "1.5", key: "pivot" }],
  ["path", { d: "M10.5 18L3 16l2.5-3L3 10.5l3-3L4 4", key: "left" }],
  ["path", { d: "M13.5 18L21 16l-2.5-3 2.5-2.5-3-3L20 4", key: "right" }],
]);

export default TrapIcon;
