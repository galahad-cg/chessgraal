import { version } from "../../package.json";
import { useI18n } from "../hooks/useI18n";
import type { MessageKey } from "../i18n";
import {
  BookOpen,
  GraduationCap,
  LayoutGrid,
  Settings,
} from "lucide-react";

export type AppTab = "library" | "import" | "results" | "training" | "settings" | "position";

type AppNavigationProps = {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  /** Phone, from another tab: name (without arrow) of the screen that « Parties » reopens (Summary, Review). */
  parkedLabel?: string;
  /** Configured Stockfish depth, shown as a tooltip on the engine indicator. */
  engineDepth?: number;
};

const tabs = [
  { id: "library", label: "nav.library", Icon: BookOpen },
  { id: "training", label: "nav.training", Icon: GraduationCap },
  { id: "position", label: "nav.position", Icon: LayoutGrid },
] as const;
const settingsTab = { id: "settings", label: "nav.settings", Icon: Settings } as const;

/** Main navigation, isolated from the application's business flow. */
export default function AppNavigation({ activeTab, onNavigate, parkedLabel, engineDepth }: AppNavigationProps) {
  const { t } = useI18n();
  // « Parties » covers the list, the import screen and the Review, which are a single one for the user.
  const isActive = (id: AppTab) => (id === "library" ? activeTab === "library" || activeTab === "import" || activeTab === "results" : activeTab === id);
  const renderTab = ({ id, label: labelKey, Icon }: { id: AppTab; label: MessageKey; Icon: typeof BookOpen }) => {
    const label = t(labelKey);
    const shownLabel = (id === "library" ? parkedLabel : undefined) ?? label;
    return (
      <button
        key={id}
        type="button"
        className={`app-tab ${isActive(id) ? "active" : ""}`}
        aria-current={isActive(id) ? "page" : undefined}
        aria-label={shownLabel}
        data-label={shownLabel}
        onClick={() => onNavigate(id)}
      >
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
        <span>{shownLabel}</span>
        {isActive(id) && <i aria-hidden="true" />}
      </button>
    );
  };

  return (
    <aside className="app-sidebar">
      <span className="sidebar-section-label">{t("nav.workspace")}</span>
      <nav aria-label={t("nav.main")} className="app-tabs">{tabs.map(renderTab)}</nav>
      <nav aria-label={t("nav.settings")} className="app-tabs app-tabs-bottom">{[settingsTab].map(renderTab)}</nav>

      <div
        className="sidebar-footer"
        title={`${t("nav.engineTitle")}${engineDepth ? t("nav.engineDepth", { depth: engineDepth }) : ""}`}
      >
        <span>v{version}</span>
      </div>
    </aside>
  );
}
