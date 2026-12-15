type BatteryLike = { charging: boolean };
type NavigatorWithBattery = { getBattery?: () => Promise<BatteryLike> };

/** Whether the browser can tell if the device is on mains power (Chromium and the Android app can; Safari and Firefox cannot). */
export function canReadPower(nav: NavigatorWithBattery = navigator as NavigatorWithBattery): boolean {
  return typeof nav.getBattery === "function";
}

/**
 * Whether “plug the device in” is worth saying: false only when the browser reports the device as charging
 * (a desktop PC always does), true when it runs on battery or when nothing can be known.
 */
export async function needsPowerAdvice(nav: NavigatorWithBattery = navigator as NavigatorWithBattery): Promise<boolean> {
  if (!nav.getBattery) return true;
  try {
    return !(await nav.getBattery()).charging;
  } catch {
    return true;
  }
}
