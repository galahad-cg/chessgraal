/**
 * Application feel: the browser's context menu (right click, long press) does not open, except where text can be
 * selected (typed fields, error details) so that copy and paste stay at hand. The event still reaches the app's own
 * handlers (right-click arrows on the board).
 */
export function noContextMenu(target: Document = document) {
  target.addEventListener("contextmenu", (event) => {
    const element = event.target instanceof Element ? event.target : null;
    if (!element?.closest('input, textarea, [contenteditable="true"], .error-boundary pre')) event.preventDefault();
  });
}
