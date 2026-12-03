import { createContext, useContext } from "react";
import { loadReviewSettings, type ReviewSettings } from "../lib/reviewSettings";

/**
 * Single channel for the settings: `App` owns them (state + saving) and provides them here; views read them with
 * `useSettings()` instead of rereading storage or receiving them as props.
 */
export const SettingsContext = createContext<ReviewSettings | null>(null);

/** Without a provider (component rendered alone, tests), we fall back to the saved settings. */
export function useSettings(): ReviewSettings {
  return useContext(SettingsContext) ?? loadReviewSettings();
}
