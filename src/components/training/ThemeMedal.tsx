import { BookOpen, BrickWall, CheckCheck, ChevronsUp, CornerUpRight, Crown, Eye, Fence, GitFork, Hand, Hash, Magnet, Pin, Shield, ShieldAlert, ShieldOff, Sword, Swords, Weight, Zap, createLucideIcon, type LucideIcon } from "lucide-react";
import type { TacticThemeId } from "../../lib/tacticThemes";
import type { GamePhase } from "../../lib/phases";
import type { MedalId } from "../../lib/themeRatings";
import Medal from "./Medal";

/** A spider web, which lucide does not have: the piece is caught, with nowhere left to go. */
const Web = createLucideIcon("web", [
  ["path", { d: "M12 12L16.2 1.8M12 12L22.2 7.8M12 12L22.2 16.2M12 12L16.2 22.2M12 12L7.8 22.2M12 12L1.8 16.2M12 12L1.8 7.8M12 12L7.8 1.8", strokeWidth: 1.3, key: "spokes" }],
  ["path", { d: "M15.8 2.8Q17.2 6.8 21.2 8.2Q19.4 12 21.2 15.8Q17.2 17.2 15.8 21.2Q12 19.4 8.2 21.2Q6.8 17.2 2.8 15.8Q4.6 12 2.8 8.2Q6.8 6.8 8.2 2.8Q12 4.6 15.8 2.8Z", strokeWidth: 1.3, key: "outer" }],
  ["path", { d: "M14.1 6.8Q14.9 9.1 17.2 9.9Q16.1 12 17.2 14.1Q14.9 14.9 14.1 17.2Q12 16.1 9.9 17.2Q9.1 14.9 6.8 14.1Q7.9 12 6.8 9.9Q9.1 9.1 9.9 6.8Q12 7.9 14.1 6.8Z", strokeWidth: 1.3, key: "inner" }],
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
  trapped: Web,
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
