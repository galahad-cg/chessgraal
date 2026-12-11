import { createLucideIcon } from "lucide-react";

/** A bear trap set open: two toothed jaws on a pivot, on a base plate. The library has no trap icon, so it is drawn on the same 24 grid and takes the same props. Filled, so that the teeth stay readable at 16 px. */
const TrapIcon = createLucideIcon("Trap", [
  ["rect", { x: "3", y: "19.5", width: "18", height: "2.5", rx: "1", fill: "currentColor", strokeWidth: "1.3", key: "base" }],
  ["circle", { cx: "12", cy: "17", r: "1.8", fill: "currentColor", strokeWidth: "1.3", key: "pivot" }],
  ["path", { d: "M10.5 16.5C6 16 3 12 3 4l4 3-1 2.5 3.5.5-.5 3 2 .5z", fill: "currentColor", strokeWidth: "1.3", key: "left" }],
  ["path", { d: "M13.5 16.5C18 16 21 12 21 4l-4 3 1 2.5-3.5.5.5 3-2 .5z", fill: "currentColor", strokeWidth: "1.3", key: "right" }],
]);

export default TrapIcon;
