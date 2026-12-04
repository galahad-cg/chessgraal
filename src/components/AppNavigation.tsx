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
  /** Configured Stockfish depth, shown as a tooltip on the engine indicator. */
  engineDepth?: number;
  /** Tab that glows to draw the eye (new data to explore there). */
  attention?: AppTab | null;
};

const tabs = [
  { id: "library", label: "nav.library", Icon: BookOpen },
  { id: "training", label: "nav.training", Icon: GraduationCap },
  { id: "position", label: "nav.position", Icon: LayoutGrid },
] as const;
const settingsTab = { id: "settings", label: "nav.settings", Icon: Settings } as const;

/** Main navigation, isolated from the application's business flow. */
export default function AppNavigation({ activeTab, onNavigate, engineDepth, attention = null }: AppNavigationProps) {
  const { t } = useI18n();
  // « Parties » covers the list, the import screen and the Review, which are a single one for the user.
  const isActive = (id: AppTab) => (id === "library" ? activeTab === "library" || activeTab === "import" || activeTab === "results" : activeTab === id);
  const renderTab = ({ id, label: labelKey, Icon }: { id: AppTab; label: MessageKey; Icon: typeof BookOpen }) => {
    const shownLabel = t(labelKey);
    return (
      <button
        key={id}
        data-tab-id={id}
        type="button"
        className={`app-tab ${isActive(id) ? "active" : ""}${attention === id && !isActive(id) ? " has-attention" : ""}`}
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
