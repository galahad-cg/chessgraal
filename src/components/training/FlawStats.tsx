import { Dumbbell } from "lucide-react";
import type { FlawStat } from "../../lib/recurringFlaw";
import { useI18n } from "../../hooks/useI18n";

/** Position flaws that come back from one game to another; the most frequent is the point to work on. */
export default function FlawStats({ stats, total, positions, onTrain }: { stats: FlawStat[]; total: number; positions: number; onTrain?: () => void }) {
  const { t } = useI18n();
  if (!stats.length) return null;
  return (
    <section className="flaw-stats">
      <h3>{t("flaw.title")}</h3>
      <div className="opening-group">
        {stats.slice(0, 3).map((stat, index) => (
          <article key={stat.label} className={`opening-row ${index === 0 ? "is-work" : ""}`}>
            <div className="opening-name">
              <strong>{stat.label}</strong>
              <span>{t("flaw.games", { games: stat.games, total })}</span>
            </div>
            <div className="opening-score">
              <div className="training-bar"><i style={{ width: `${Math.round((stat.games / total) * 100)}%` }} /></div>
              <strong>{t("fmt.percent", { value: Math.round((stat.games / total) * 100) })}</strong>
            </div>
            {index === 0 && <span className="opening-errors flaw-advice">{stat.advice}</span>}
            {index === 0 && onTrain && positions > 0 && (
              <button type="button" className="secondary-button flaw-train" title={t("stat.trainTitle", { count: Math.min(positions, 10) })} onClick={onTrain}><Dumbbell size={16} aria-hidden="true" />{t("stat.train", { count: Math.min(positions, 10) })}</button>
            )}
          </article>
        ))}
      </div>
      <p className="training-footnote">{t("flaw.foot")}</p>
    </section>
  );
}
