import { useEffect, type CSSProperties } from "react";
import { useI18n } from "../hooks/useI18n";

/**
 * Ephemeral banner « action done — Undo »: the action is already applied, it closes by itself after `duration` ms.
 * A bar at the bottom empties during this delay; the caller sets a different `key` at each new action to restart the countdown.
 */
export default function UndoToast({
  message,
  onUndo,
  onDismiss,
  duration = 8000,
  actionLabel,
}: {
  message: string;
  /** Button label (« Annuler » by default). */
  actionLabel?: string;
  /** Without an action, the banner shows only the message. */
  onUndo?: () => void;
  onDismiss: () => void;
  duration?: number;
}) {
  const { t } = useI18n();
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [message, duration, onDismiss]);

  return (
    <div className="undo-toast" role="status" style={{ "--undo-duration": `${duration}ms` } as CSSProperties}>
      <span>{message}</span>
      {onUndo && <button type="button" className="undo-toast-action" onClick={onUndo}>{actionLabel ?? t("common.cancel")}</button>}
      <span className="undo-toast-timer" aria-hidden="true" />
    </div>
  );
}
