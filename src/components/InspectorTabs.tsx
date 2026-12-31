import type { KeyboardEvent } from "react";

export type InspectorTab<T extends string> = { id: T; label: string; disabled?: boolean; title?: string };

const STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/** Inspector tabs to the right of the board (Review, Position, training): one row, whatever their number. Tab reaches the row once, the arrows walk along it. */
export default function InspectorTabs<T extends string>({ tabs, value, onChange, label }: { tabs: readonly InspectorTab<T>[]; value: T | null; onChange: (tab: T) => void; label: string }) {
  const usable = tabs.filter((tab) => !tab.disabled);
  const reached = usable.some((tab) => tab.id === value) ? value : usable[0]?.id;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = STEPS[event.key];
    if (!step || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !usable.length) return;
    // The same arrows step through the moves of the board.
    event.preventDefault();
    event.stopPropagation();
    const next = step(usable.findIndex((tab) => tab.id === reached), usable.length);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")[next]?.focus();
    if (usable[next].id !== value) onChange(usable[next].id);
  }

  return (
    <div className="inspector-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={value === tab.id} tabIndex={tab.id === reached ? 0 : -1} className={value === tab.id ? "active" : ""} disabled={tab.disabled} title={tab.title} onClick={() => { if (value !== tab.id) onChange(tab.id); }}>
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
