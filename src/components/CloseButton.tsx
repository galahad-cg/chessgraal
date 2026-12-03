import type { ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  /** Accessible label (and default tooltip). */
  label: string;
  onClick: () => void;
  title?: string;
  className?: string;
  /** Visible text next to the cross (hidden on phone by the caller's stylesheet). */
  children?: ReactNode;
};

/** Shared round « close / leave » button (settings, exercise…). */
export default function CloseButton({ label, onClick, title, className = "", children }: Props) {
  return (
    <button type="button" className={`close-button ${className}`.trim()} title={title ?? label} aria-label={label} onClick={onClick}>
      <X size={15} strokeWidth={2.5} aria-hidden="true" />
      {children}
    </button>
  );
}
