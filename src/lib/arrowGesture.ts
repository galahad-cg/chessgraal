/** The gesture for drawing an arrow (long press, held right click) is explained only once: at the first arrow exercise, never again afterwards. */
const KEY = "chessgraal-arrow-gesture-taught-v1";

export function arrowGestureTaught(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true; // storage unavailable: better not to repeat it than to repeat it at every exercise
  }
}

export function markArrowGestureTaught(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* stockage indisponible */
  }
}
