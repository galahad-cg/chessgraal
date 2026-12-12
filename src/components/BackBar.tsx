import { ChevronLeft } from "lucide-react";
import { useI18n } from "../hooks/useI18n";

/** Back from a sub-screen, at the top of the content: the main navigation keeps its tabs, it no longer serves to go back. */
export default function BackBar({ label, onBack, covered = false, titleRef }: { label: string; onBack: () => void; covered?: boolean; titleRef?: (node: HTMLDivElement | null) => void }) {
  const { t } = useI18n();
  // Under a window on top (settings): hidden but kept in the page, so that the content behind does not jump up.
  return (
    <div className={covered ? "back-bar is-covered" : "back-bar"}>
      <button type="button" className="back-bar-button" onClick={onBack} aria-label={t("nav.backTo", { label })} title={t("nav.backTo", { label })}>
        <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
        <span>{label}</span>
      </button>
      {titleRef && <div className="back-bar-title" ref={titleRef} />}
    </div>
  );
}
