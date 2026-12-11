import { createLucideIcon } from "lucide-react";

/** A bear trap set open: two toothed jaws sloping down to a pivot, on a base arc. The library has no trap icon, so it is drawn like the others (24 grid, 2 px round outline) and takes the same props. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M14.9 13.7l7.2-2.1-2.9-5.9-1 6-2.6-5-1 6z", key: "right" }],
  ["path", { d: "M9.1 13.7L1.9 11.6l2.9-5.9 1 6 2.6-5 1 6z", key: "left" }],
  ["circle", { cx: "12", cy: "14.5", r: "1.6", key: "pivot" }],
  ["path", { d: "M2.5 20c0 1.2 4 2 9.5 2s9.5-.8 9.5-2", key: "base" }],
]);

export default TrapIcon;
