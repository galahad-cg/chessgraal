/** True if the keyboard event comes from an input field: the board shortcuts must not fire there (checkboxes excepted). */
export function isTypingTarget(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLElement
    && (event.target.isContentEditable || Boolean(event.target.closest("input:not([type='checkbox']):not([type='radio']), textarea, select, [contenteditable='true']")));
}

/** Activates the active button of `container` that declares this key (`aria-keyshortcuts`): same effect as a click. */
export function pressShortcut(event: KeyboardEvent, container: HTMLElement | null): void {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
  if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
  const enter = event.key === "Enter";
  if (!enter && !/^[a-z]$/i.test(event.key)) return;
  // Enter keeps its meaning on the element that has the focus (button, board square).
  if (enter && event.target instanceof HTMLElement && event.target.closest("button, a, [tabindex]")) return;
  const button = container?.querySelector<HTMLButtonElement>(`button[aria-keyshortcuts="${enter ? "Enter" : event.key.toUpperCase()}"]:not(:disabled)`);
  if (!button) return;
  event.preventDefault();
  button.click();
}
