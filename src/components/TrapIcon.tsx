import { createLucideIcon } from "lucide-react";

/** An open book with a burst coming out of it: the trap hidden in an opening line. The library has no trap icon, so it is drawn like the others (24 grid, 2 px round outline) and takes the same props. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M8.5 13L6.6 10.5l3.5-.5L12 2.5l1.9 7.5 3.5.5-1.9 2.5", key: "burst" }],
  ["path", { d: "M3 13.5c3-.5 6 .3 9 2.7 3-2.4 6-3.2 9-2.7", key: "pages" }],
  ["path", { d: "M3 13.5 2 17l10 4 10-4-1-3.5", key: "cover" }],
]);

export default TrapIcon;
