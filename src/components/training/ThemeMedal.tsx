import { BrickWall, CheckCheck, ChevronsUp, CornerUpRight, Crown, Eye, Fence, GitFork, Hand, Hash, Magnet, Pin, Shield, ShieldAlert, ShieldOff, Sword, Weight, Zap, createLucideIcon, type LucideIcon } from "lucide-react";
import type { TacticThemeId } from "../../lib/tacticThemes";
import type { MedalId } from "../../lib/themeRatings";
import Medal from "./Medal";

/** A bird cage, which lucide does not have: the piece has nowhere left to go. */
const Cage = createLucideIcon("cage", [
  ["path", { d: "M12 2v2.5", key: "ring" }],
  ["path", { d: "M4.5 20.5V12a7.5 7.5 0 0 1 15 0v8.5", key: "dome" }],
  ["path", { d: "M3 20.5h18", key: "floor" }],
  ["path", { d: "M9.5 5v15.5M14.5 5v15.5", key: "bars" }],
]);

const THEME_ICON: Record<TacticThemeId, LucideIcon> = {
  mate: Hash,
  "back-rank": Fence,
  smothered: BrickWall,
  fork: GitFork,
  pin: Pin,
  skewer: Sword,
  discovered: Eye,
  "double-check": CheckCheck,
  intermezzo: Zap,
  hanging: Hand,
  trapped: Cage,
  overload: Weight,
  deflection: CornerUpRight,
  attraction: Magnet,
  removal: ShieldOff,
  promotion: ChevronsUp,
  defense: Shield,
  "exposed-king": ShieldAlert,
  endgame: Crown,
};

/** A tactical theme's medal: its own symbol on the shared coin. */
export default function ThemeMedal({ theme, medal }: { theme: TacticThemeId; medal: MedalId | null }) {
  return <Medal icon={THEME_ICON[theme]} medal={medal} />;
}
