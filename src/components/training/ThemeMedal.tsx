import { useId } from "react";
import { BrickWall, CheckCheck, ChevronsUp, CornerUpRight, Crown, Eye, Fence, GitFork, Hand, Hash, Lock, Magnet, Pin, Shield, ShieldAlert, ShieldOff, Sword, Weight, Zap, type LucideIcon } from "lucide-react";
import type { TacticThemeId } from "../../lib/tacticThemes";
import type { MedalId } from "../../lib/themeRatings";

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
  trapped: Lock,
  overload: Weight,
  deflection: CornerUpRight,
  attraction: Magnet,
  removal: ShieldOff,
  promotion: ChevronsUp,
  defense: Shield,
  "exposed-king": ShieldAlert,
  endgame: Crown,
};

/** A tactical theme's coin: its symbol struck in the metal earned, an outline before. Decorative: the row says the same in words. */
export default function ThemeMedal({ theme, medal }: { theme: TacticThemeId; medal: MedalId | null }) {
  const clip = useId();
  const Icon = THEME_ICON[theme];
  return <svg className="theme-medal" data-metal={medal ?? "none"} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    {medal ? <>
      <clipPath id={clip}><circle cx="24" cy="24" r="22" /></clipPath>
      <circle className="metal-base" cx="24" cy="24" r="22" />
      <g clipPath={`url(#${clip})`}><path className="metal-shade" d="M48 4V48H8Z" opacity=".45" /></g>
      <circle className="metal-line" cx="24" cy="24" r="22" />
      <circle className="metal-light" cx="24" cy="24" r="17.5" />
      <path className="metal-rim" d="M7.8 24A16.2 16.2 0 0 1 24 7.8" />
    </> : <circle className="metal-empty" cx="24" cy="24" r="22" />}
    <Icon className="theme-medal-icon" x={14} y={14} width={20} height={20} strokeWidth={2.2} />
  </svg>;
}
