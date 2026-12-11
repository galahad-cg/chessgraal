import { createLucideIcon } from "lucide-react";

/** The library's open book (BookOpen, scaled down) with a burst coming out of it: the trap hidden in an opening line. The library has no trap icon, so it is composed here and takes the same props as the others. */
const TrapIcon = createLucideIcon("Trap", [
  ["path", { d: "M12 10.8V22", key: "spine" }],
  [
    "path",
    {
      d: "M17.6 20.6A1.4 1.4 0 0 0 19 19.2V10.8a1.4 1.4 0 0 0-1.4-1.4L14.8 9.4A3.5 3.5 0 0 0 12 10.8a3.5 3.5 0 0 0-2.8-1.4H6.4A1.4 1.4 0 0 0 5 10.8v8.4a1.4 1.4 0 0 0 1.4 1.4H9.2a3.5 3.5 0 0 1 2.8 1.4 3.5 3.5 0 0 1 2.8-1.4z",
      key: "book",
    },
  ],
  ["path", { d: "M8.6 10.6 3.1 8.7l5.8-.3L6.3 4.3l4.4 2.5L12 1.5l1.3 5.3 4.4-2.5-2.6 4.1 5.8.3-5.5 1.9", key: "burst" }],
]);

export default TrapIcon;
