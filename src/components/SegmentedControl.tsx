import type { ReactNode } from "react";
import "./SegmentedControl.css";

export interface SegmentedOption<T> { value: T; label: ReactNode; count?: ReactNode; disabled?: boolean }

interface SegmentedControlProps<T> {
  /** Accessible name of the group. */
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** Layout only (margin, width): the look is the same everywhere. */
  className?: string;
}

/** “Pick one among several” on the same screen (a filter, a view, a side). Screen-level tabs are InspectorTabs. */
export function SegmentedControl<T extends string | number | null>({ label, value, options, onChange, className }: SegmentedControlProps<T>) {
  return (
    <div className={className ? `segmented ${className}` : "segmented"} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={String(option.value)} type="button" className={option.value === value ? "is-active" : ""} aria-pressed={option.value === value} disabled={option.disabled} onClick={() => onChange(option.value)}>{option.label}{option.count !== undefined && <small>{option.count}</small>}</button>
      ))}
    </div>
  );
}

/** The same control with its name written beside it, on one row. */
export function LabelledSegmented<T extends string | number | null>(props: SegmentedControlProps<T>) {
  return (
    <div className="labelled-segmented">
      <span>{props.label}</span>
      <SegmentedControl {...props} />
    </div>
  );
}
