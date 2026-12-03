import { Dumbbell } from "lucide-react";
import { formatNumber } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { ENDGAME_COST_MIN_PAWNS, endgameCostLine, type EndgameStat } from "../../lib/endgameStats";

type Training = { stat: EndgameStat; positions: number; onTrain?: () => void };

/** My endgames: average loss in pawns per endgame type, and a session on the costliest type. */
export default function EndgameStats({ stats, training = null }: { stats: EndgameStat[]; training?: Training | null }) {
  const { t } = useI18n();
  if (!stats.length) return null;
  return (
    <section className="opening-stats endgame-stats">
      <h3>{t("endgame.title")}</h3>
      <div className="opening-group">
        {stats.slice(0, 3).map((stat) => {
          const costly = stat.lossPawns >= ENDGAME_COST_MIN_PAWNS;
          const trainHere = training?.stat === stat;
          return (
            <article key={stat.type} className={`opening-row ${trainHere ? "is-work" : ""}`}>
              <div className="opening-name">
                <strong>{stat.label}</strong>
                <span>{t("stat.games", { games: stat.games })}</span>
              </div>
              <span className="opening-errors">{t("endgame.errors", { value: formatNumber(stat.errorsPerGame) })}{costly ? t("stat.lostPerGame", { value: formatNumber(stat.lossPawns) }) : ""}</span>
              {trainHere && <span className="opening-cost">{endgameCostLine(stat)}.</span>}
              {trainHere && training.onTrain && training.positions > 0 && (
                <button type="button" className="secondary-button flaw-train endgame-train" title={t("stat.trainTitle", { count: Math.min(training.positions, 10) })} onClick={training.onTrain}><Dumbbell size={16} aria-hidden="true" />{t("stat.train", { count: Math.min(training.positions, 10) })}</button>
              )}
            </article>
          );
        })}
      </div>
      <p className="training-footnote">{t("endgame.foot")}</p>
    </section>
  );
}
