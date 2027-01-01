import { Dumbbell } from "lucide-react";
import type { MotifCount, TacticThemeId } from "../../lib/tacticThemes";
import { useI18n } from "../../hooks/useI18n";
import { ThemePicture } from "./ThemePicture";

function MotifList({ title, entries, faults, trainable, onTrain }: { title: string; entries: MotifCount[]; faults: number; trainable?: Set<TacticThemeId>; onTrain?: (id: TacticThemeId) => void }) {
  const { t } = useI18n();
  if (!entries.length) return null;
  const train = onTrain && trainable?.has(entries[0].id) ? onTrain : undefined;
  return (
    <div className="opening-group">
      <h4>{title}</h4>
      {entries.slice(0, 3).map((entry, index) => {
        const pct = Math.round((entry.count / faults) * 100);
        return (
          <article key={entry.id} className={`opening-row ${index === 0 && train ? "is-work" : ""}`}>
            <ThemePicture id={entry.id} />
            <div className="opening-name">
              <strong>{entry.label}</strong>
              <span>{t("motif.count", { count: entry.count, faults })}</span>
            </div>
            <div className="opening-score">
              <div className="training-bar"><i style={{ width: `${pct}%` }} /></div>
              <strong>{t("fmt.percent", { value: pct })}</strong>
            </div>
            {index === 0 && train && <button type="button" className="secondary-button flaw-train" title={t("motif.trainTitle")} onClick={() => train(entry.id)}><Dumbbell size={16} aria-hidden="true" />{t("motif.train")}</button>}
          </article>
        );
      })}
    </div>
  );
}

/** The tactical motifs of your mistakes: those you did not see, and those you offered to the opponent. */
export default function MotifStats({ faults, missed, offered, trainable, onTrain }: { faults: number; missed: MotifCount[]; offered: MotifCount[]; trainable?: Set<TacticThemeId>; onTrain?: (id: TacticThemeId) => void }) {
  const { t } = useI18n();
  if (!faults || (!missed.length && !offered.length)) return null;
  return (
    <section className="motif-stats">
      <h3>{t("motif.title")}</h3>
      <MotifList title={t("motif.missed")} entries={missed} faults={faults} trainable={trainable} onTrain={onTrain} />
      <MotifList title={t("motif.offered")} entries={offered} faults={faults} />
      <p className="training-footnote">{t("motif.foot")}</p>
    </section>
  );
}
