import "./SelectField.css";

export type SelectOption<T extends string | number> = { value: T; label: string; disabled?: boolean; lang?: string };

/**
 * The application's dropdown: same template as the search field (`SearchField`), chevron in the theme's colours.
 * It remains a real <select> (keyboard, screen readers, the phone's native list). The caller only passes a placement class
 * (width, flex): the visual style is here, nowhere else.
 */
export default function SelectField<T extends string | number>({ value, onChange, options, label, className, disabled, id }: {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  /** Accessible name of the list. */
  label: string;
  className?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <select
      id={id}
      className={`select-field${className ? ` ${className}` : ""}`}
      aria-label={label}
      value={String(value)}
      disabled={disabled}
      onChange={(event) => {
        const picked = options.find((option) => String(option.value) === event.target.value);
        if (picked) onChange(picked.value);
      }}
    >
      {options.map((option) => <option key={String(option.value)} value={String(option.value)} disabled={option.disabled} lang={option.lang}>{option.label}</option>)}
    </select>
  );
}
