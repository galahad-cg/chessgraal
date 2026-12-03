import { createContext } from "react";
import type { GalahadLife, LifeEffect } from "../../lib/galahadLife";

/** What the Review gives Galahad's avatar: its state at the displayed position, and the reaction to the last move played forward. */
export type LifeReactionValue = { life: GalahadLife; effect: LifeEffect | null };
export const LifeReactionContext = createContext<LifeReactionValue | null>(null);

/** Beyond that, a reaction is already old (the component remounted after fast scrolling): it is not replayed. */
export const FRESH_MS = 1200;
