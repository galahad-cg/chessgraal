import { Capacitor } from "@capacitor/core";

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

/**
 * The browser (PWA) is on a slow link or asked to save data: the heavy parts (training, problem bank) are then fetched when the user
 * opens them, not in the background. The Android app has everything on the device, so nothing is downloaded there.
 */
export function savingData(): boolean {
  if (Capacitor.isNativePlatform()) return false;
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  return connection?.saveData === true || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g" || connection?.effectiveType === "3g";
}
