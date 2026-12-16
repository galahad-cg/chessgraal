import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { ShieldCheck } from "lucide-react";
import { useI18n } from "../hooks/useI18n";
import { isFirefox, isStoragePersistent, requestPersistentStorage } from "../lib/persistentStorage";

const FIREFOX_STEPS = ["settings.persistStep1", "settings.persistStep2", "settings.persistStep3"] as const;

/**
 * Settings row: is the browser allowed to keep the games for good? Firefox is the one browser that asks the user, so only
 * there a button asks again (and the steps are given when it refuses). The others decide on their own: a hint is shown instead.
 */
export default function PersistentStorageRow() {
  const { t } = useI18n();
  const [persistent, setPersistent] = useState<boolean | null>(null);
  const [refusals, setRefusals] = useState(0);
  // Outside Firefox, asking is silent: opening the Settings asks again, so a new bookmark counts at once.
  useEffect(() => { void (isFirefox() ? isStoragePersistent() : requestPersistentStorage()).then(setPersistent); }, []);
  if (persistent === null || Capacitor.isNativePlatform()) return null;
  const firefox = isFirefox();
  const protect = async () => {
    const granted = await requestPersistentStorage();
    setPersistent(granted === true);
    if (granted !== true) setRefusals((n) => n + 1);
  };
  return (
    <div className="review-setting-row">
      <span>
        <strong>{t("settings.persist")}</strong>
        <small>{persistent ? t("settings.persistOn") : t("settings.persistOff")}</small>
        {!persistent && (firefox ? refusals > 0 : true) && (
          <div role="note" className="setting-note">
            <small>{refusals > 1 && <strong>{t("settings.persistStill")} </strong>}{t(firefox ? "settings.persistStepsFirefox" : "settings.persistSteps")}</small>
            {firefox && <ol>{FIREFOX_STEPS.map((key) => <li key={key}>{t(key)}</li>)}</ol>}
          </div>
        )}
      </span>
      {!persistent && firefox && <button type="button" className="secondary-button" onClick={() => void protect()}><ShieldCheck size={16} aria-hidden="true" />{t("settings.persistAsk")}</button>}
    </div>
  );
}
