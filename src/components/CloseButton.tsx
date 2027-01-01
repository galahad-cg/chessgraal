import { X, type LucideIcon } from "lucide-react";

type Props = {
  /** Accessible label (and default tooltip). */
  label: string;
  onClick: () => void;
  title?: string;
  className?: string;
  /** Same round button for a neighbouring action (minimise a banner): another icon than the cross. */
  icon?: LucideIcon;
};

/** Shared round “close / leave” button (settings, banners, saved positions…). `className` only places it. */
export default function CloseButton({ label, onClick, title, className = "", icon: Icon = X }: Props) {
  return (
    <button type="button" className={`close-button ${className}`.trim()} title={title ?? label} aria-label={label} onClick={onClick}>
      <Icon size={15} strokeWidth={2.5} aria-hidden="true" />
    </button>
  );
}
