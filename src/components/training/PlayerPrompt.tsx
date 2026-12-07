import { useState } from "react";
import { Check } from "lucide-react";
import { useI18n } from "../../hooks/useI18n";

/** « Who are you in your games? » prompt: username input or choice among the three players with the most analysed games. */
export default function PlayerPrompt({ players, onSave }: { players: string[]; onSave: (name: string) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const submit = () => { if (name.trim()) onSave(name.trim()); };
  return <div className="player-prompt">
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <input type="text" value={name} maxLength={40} placeholder={t("prompt.placeholder")} aria-label={t("prompt.placeholder")} spellCheck={false} onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="primary-button" disabled={!name.trim()}><Check size={16} aria-hidden="true" />{t("prompt.save")}</button>
    </form>
    {players.length > 0 && <>
      <small>{t("prompt.or")}</small>

      <div className="player-prompt-chips">
        {players.slice(0, 3).map((player) => <button key={player} type="button" className="secondary-button" onClick={() => onSave(player)}>{player}</button>)}
      </div>
    </>}
  </div>;
}
