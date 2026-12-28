import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import type { MedalId } from "../../lib/themeRatings";

/** A coin with a symbol struck in the metal earned, an outline before. Decorative: the text next to it says the same in words. */
export default function Medal({ icon: Icon, medal }: { icon: LucideIcon; medal: MedalId | null }) {
  const clip = useId();
  return <svg className="medal" data-metal={medal ?? "none"} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    {medal ? <>
      <clipPath id={clip}><circle cx="24" cy="24" r="22" /></clipPath>
      <circle className="metal-base" cx="24" cy="24" r="22" />
      <g clipPath={`url(#${clip})`}><path className="metal-shade" d="M48 4V48H8Z" opacity=".45" /></g>
      <circle className="metal-line" cx="24" cy="24" r="22" />
      <circle className="metal-light" cx="24" cy="24" r="17.5" />
      <path className="metal-rim" d="M7.8 24A16.2 16.2 0 0 1 24 7.8" />
    </> : <circle className="metal-empty" cx="24" cy="24" r="22" />}
    <Icon x={14} y={14} width={20} height={20} strokeWidth={2.2} />
  </svg>;
}
