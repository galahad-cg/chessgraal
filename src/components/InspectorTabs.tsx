export type InspectorTab<T extends string> = { id: T; label: string; disabled?: boolean; title?: string };

/** Inspector tabs to the right of the board (Review, Position, training): as many equal columns as tabs. */
export default function InspectorTabs<T extends string>({ tabs, value, onChange, label }: { tabs: readonly InspectorTab<T>[]; value: T | null; onChange: (tab: T) => void; label: string }) {
  return (
    <div className="inspector-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={value === tab.id} className={value === tab.id ? "active" : ""} disabled={tab.disabled} title={tab.title} onClick={() => { if (value !== tab.id) onChange(tab.id); }}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
