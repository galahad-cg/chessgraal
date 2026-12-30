import { BookOpen, BrickWall, CheckCheck, ChevronsUp, CornerUpRight, Crown, Eye, Fence, GitFork, Hand, Hash, Magnet, Pin, Shield, ShieldAlert, ShieldOff, Sword, Swords, Weight, Zap, createLucideIcon, type LucideIcon } from "lucide-react";
import type { TacticThemeId } from "../../lib/tacticThemes";
import type { GamePhase } from "../../lib/phases";
import type { MedalId } from "../../lib/themeRatings";
import Medal from "./Medal";

/** A piece hemmed in from its four sides, which lucide does not have: it has nowhere left to go. */
const Cornered = createLucideIcon("cornered", [
  ["path", { d: "M8.5 2.5L12 6L15.5 2.5M8.5 21.5L12 18L15.5 21.5M2.5 8.5L6 12L2.5 15.5M21.5 8.5L18 12L21.5 15.5", key: "sides" }],
  ["circle", { cx: 12, cy: 12, r: 2.8, fill: "currentColor", stroke: "none", key: "piece" }],
]);

export const THEME_ICON: Record<TacticThemeId | GamePhase, LucideIcon> = {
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
  trapped: Cornered,
  overload: Weight,
  deflection: CornerUpRight,
  attraction: Magnet,
  removal: ShieldOff,
  promotion: ChevronsUp,
  defense: Shield,
  "exposed-king": ShieldAlert,
  opening: BookOpen,
  middlegame: Swords,
  endgame: Crown,
};

/** The medal of a tactical theme, or of a phase of the game: its own symbol on the shared coin. */
export default function ThemeMedal({ theme, medal }: { theme: TacticThemeId | GamePhase; medal: MedalId | null }) {
  return <Medal icon={THEME_ICON[theme]} medal={medal} />;
}
