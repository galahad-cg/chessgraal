import { createLucideIcon } from "lucide-react";

/** A bear trap seen from above: ring, two toothed jaws, the pivot bar and its pin. The library has no trap icon, so it is composed here and takes the same props as the others. */
const TrapIcon = createLucideIcon("Trap", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "ring" }],
  ["circle", { cx: "12", cy: "12", r: "2", key: "pin" }],
  ["path", { d: "M4.9 4.9L10.6 10.6", key: "bar1" }],
  ["path", { d: "M13.4 13.4L19.1 19.1", key: "bar2" }],
  ["path", { d: "M13.1 3.9L12.9 7.5L16.6 7.4L16.5 11.1L20.1 10.9", key: "jaw1" }],
  ["path", { d: "M3.9 13.1L7.5 12.9L7.4 16.6L11.1 16.5L10.9 20.1", key: "jaw2" }],
]);

export default TrapIcon;
