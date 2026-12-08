import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useBackToClose } from "../hooks/useBackToClose";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useI18n } from "../hooks/useI18n";

type ConfirmDialogProps = {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmDialog({ title, children, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  useBackToClose(onCancel);

  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div ref={dialog} className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(event) => event.stopPropagation()}>
        <h3 id="confirm-title">{title}</h3>
        <div className="confirm-body">{children}</div>
        <div className="confirm-actions">
          <button type="button" className="secondary-button" autoFocus onClick={onCancel}><X size={16} aria-hidden="true" />{t("common.cancel")}</button>
          <button type="button" className="danger-button" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
