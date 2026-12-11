import { createLucideIcon } from "lucide-react";

/** A knight caught in a bear trap: the toothed jaws close on its neck, a pivot and a base arc under them. The library has no trap icon, so it is drawn like the others (24 grid, 2 px round outline) and takes the same props. The knight is Lucide's own, scaled down. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M15.4 13.5c.75-1.5 1.9-3.75 1.9-6.75a5.25 5.25 0 0 0-5.25-5.25H7.98a.75.75 0 0 0-.58 1.23L8.25 3.75l-1.74 4.35a1.5 1.5 0 0 0 .71 1.89l2.15 1.09", key: "knight" }],
  ["path", { d: "M15.9 18.7l6.4-1.4-2-4.7-1.3 4.6-1.8-4-1.4 4.6z", key: "right" }],
  ["path", { d: "M8.1 18.7l-6.4-1.4 2-4.7 1.3 4.6 1.8-4 1.4 4.6z", key: "left" }],
  ["circle", { cx: "12", cy: "19.5", r: "1.5", key: "pivot" }],
  ["path", { d: "M2.5 20c0 1.2 4 2 9.5 2s9.5-.8 9.5-2", key: "base" }],
]);

export default TrapIcon;
