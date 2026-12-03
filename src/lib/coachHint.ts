/** « Touche Galahad… » tooltip: shown only once, then never again. */
const KEY = "chessgraal-coach-avatar-hint-v1";

export function avatarHintSeen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true; // storage unavailable: better to show nothing than to show it every time
  }
}

export function markAvatarHintSeen(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* stockage indisponible */
  }
}

export function forgetAvatarHint(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible */
  }
}
