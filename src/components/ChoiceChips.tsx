import type { ReactNode } from "react";

type ChoiceChipsProps<T extends string | number> = {
  label: string;
  value: T;
  /** `content` replaces the label in the chip (an avatar, for example); `label` remains the name read and the tooltip. */
  options: readonly { value: T; label: string; content?: ReactNode }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
};

/** Single choice among a few short values, as chips (like the theme): one tap, the value stays visible. */
export default function ChoiceChips<T extends string | number>({ label, value, options, onChange, disabled, className }: ChoiceChipsProps<T>) {
  return (
    <div className={`app-theme-chips choice-chips${className ? ` ${className}` : ""}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} aria-label={option.content ? option.label : undefined} title={option.content ? option.label : undefined} disabled={disabled} className="app-theme-chip" data-text={option.content ? undefined : option.label} onClick={() => onChange(option.value)}>{option.content ?? option.label}</button>
      ))}
    </div>
  );
}
