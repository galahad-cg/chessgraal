import { useSyncExternalStore } from "react";
import { isEngineBusy, subscribeEngineActivity } from "../lib/engineActivity";

/** True while Stockfish works for what is on screen (see `engineActivity`). */
export const useEngineBusy = (): boolean => useSyncExternalStore(subscribeEngineActivity, isEngineBusy, () => false);
