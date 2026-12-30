import { useSyncExternalStore } from "react";
import { medalShower, medalsRevision, subscribeMedals } from "../lib/medalAwards";

/** The medal to show for a theme or a workshop: the new one only once it has been presented. */
export function useShownMedals() {
  useSyncExternalStore(subscribeMedals, medalsRevision);
  return medalShower();
}
