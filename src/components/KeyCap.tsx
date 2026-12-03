import { useSettings } from "../hooks/useSettings";

/** Key of a shortcut: in its button, or in a help text when the action has no button. Follows the tips setting. */
export default function KeyCap({ children }: { children: string }) {
  const { showTips } = useSettings();
  if (!showTips) return null;
  return <kbd className="key-cap" aria-hidden="true">{children}</kbd>;
}
