import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { ShieldCheck } from "lucide-react";
import { useI18n } from "../hooks/useI18n";
import { isStoragePersistent, requestPersistentStorage } from "../lib/persistentStorage";

const FIREFOX_STEPS = ["settings.persistStep1", "settings.persistStep2", "settings.persistStep3"] as const;

/** Settings row: is the browser allowed to keep the games for good? If not, a button asks again and the steps are given when it refuses. */
export default function PersistentStorageRow() {
  const { t } = useI18n();
  const [persistent, setPersistent] = useState<boolean | null>(null);
  const [refusals, setRefusals] = useState(0);
  useEffect(() => { void isStoragePersistent().then(setPersistent); }, []);
  if (persistent === null || Capacitor.isNativePlatform()) return null;
  const firefox = /Firefox\//.test(navigator.userAgent);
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
        {refusals > 0 && !persistent && (
          <div role="note" className="setting-note">
            <small>{refusals > 1 && <strong>{t("settings.persistStill")} </strong>}{t(firefox ? "settings.persistStepsFirefox" : "settings.persistSteps")}</small>
            {firefox && <ol>{FIREFOX_STEPS.map((key) => <li key={key}>{t(key)}</li>)}</ol>}
          </div>
        )}
      </span>
      {!persistent && <button type="button" className="secondary-button" onClick={() => void protect()}><ShieldCheck size={16} aria-hidden="true" />{t("settings.persistAsk")}</button>}
    </div>
  );
}
