/** True if the browser has an input (touch, click, key) waiting to be processed; false without this API. */
export function inputPending(): boolean {
  try { return (navigator as Navigator & { scheduling?: { isInputPending?: () => boolean } }).scheduling?.isInputPending?.() === true; } catch { return false; }
}
