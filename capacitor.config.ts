import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.chessgraal.app",
  appName: "Chessgraal",
  webDir: "dist",
  plugins: {
    // Full screen: the app's background goes under the system bars (light icons), the margins come from env(safe-area-inset-*).
    SystemBars: { style: "DARK", insetsHandling: "css", initialViewportFitValueHint: "cover" },
    // Notification icon: white silhouette of Galahad (res/drawable/ic_stat_galahad.xml; Android keeps only one colour there), tinted with Sienne amber.
    // In colour, the black Galahad of the dark Sienne theme comes as the large icon (res/drawable-nodpi/ic_large_galahad.png, set in trainingReminder.ts).
    LocalNotifications: { smallIcon: "ic_stat_galahad", iconColor: "#d98a4e" },
  },
};

export default config;
