import { useEffect, type RefObject } from "react";
import { pressShortcut } from "../lib/keyboard";

/** Action buttons of a panel: each key triggers the button displayed in `container` that declares it (`aria-keyshortcuts`). */
export function useActionShortcuts(container: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => pressShortcut(event, container.current);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [container]);
}
