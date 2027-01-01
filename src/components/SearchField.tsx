import { useRef } from "react";
import { Search, X } from "lucide-react";
import { useStuck } from "../hooks/useStuck";
import "./SearchField.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Accessible label of the field. */
  label: string;
  placeholder: string;
  /** Accessible label of the cross that clears the field. */
  clearLabel: string;
  id?: string;
  /** Caller's class: the field's place in its bar (width, order), never its appearance. */
  className?: string;
  /** The field stays at the top of its list: `data-stuck` while it is held there. */
  sticky?: boolean;
};

/** Shared search field (Games, opening learning): magnifier, input, cross to clear. */
export default function SearchField({ value, onChange, label, placeholder, clearLabel, id, className = "", sticky = false }: Props) {
  const field = useRef<HTMLDivElement>(null);
  useStuck(field, sticky);
  return (
    <div ref={field} className={`search-field ${className}`.trim()}>
      <Search className="search-field-icon" size={15} aria-hidden="true" />
      <input id={id} className="search-field-input" type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={label} />
      {value && (
        <button type="button" className="search-field-clear" onClick={() => onChange("")} aria-label={clearLabel}>
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
