import { BookOpen, Dumbbell } from "lucide-react";
import { L } from "../../lib/hints/core";
import CountUp from "../CountUp";
import { formatNumber } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { openingName } from "../../lib/openings";
import { OPENING_COST_MIN_PAWNS,
 openingCostLine, type OpeningStat } from "../../lib/diagnostic";

type Training = { stat: OpeningStat; positions: number; onTrain?: () => void };

function OpeningList({ title, stats, training, onLearn }: { title: string; stats: OpeningStat[]; training: Training | null; onLearn?: (stat: OpeningStat) => void }) {
  const { t } = useI18n();
  if (!stats.length) return null;
  return (
    <div className="opening-group">
      <h4>{title}</h4>
      {stats.slice(0, 3).map((stat) => {
        const costly = stat.openingLossPawns >= OPENING_COST_MIN_PAWNS;
        const trainHere = training?.stat === stat;
        return (
          <article key={`${stat.color}-${stat.opening}`} className={`opening-row ${stat.toWork || trainHere ? "is-work" : ""}`}>
            <div className="opening-name">
              <strong>{openingName(stat.opening)}</strong>
              <span>{t("opening.record", { games: stat.games, wins: stat.wins, draws: stat.draws, losses: stat.losses })}</span>
            </div>
            <div className="opening-score" title={t("opening.scoreTitle")}>
              <div className="training-bar"><i style={{ width: `${stat.scorePct}%` }} /></div>
              <strong><CountUp value={stat.scorePct} decimals={0} suffix="%" /></strong>
            </div>
            <span className="opening-errors">{t("opening.errors", { value: formatNumber(stat.openingErrorsPerGame) })}{costly ? t("stat.lostPerGame", { value: formatNumber(stat.openingLossPawns) }) : ""}</span>
            {stat.toWork && <span className="opening-flag">{t("opening.toWork")}</span>}
            {trainHere && <span className="opening-cost">{openingCostLine(stat)}.</span>}
            {trainHere && training.onTrain && training.positions > 0 && (
              <button type="button" className="secondary-button flaw-train" title={t("stat.trainTitle", { count: Math.min(training.positions, 10) })} onClick={training.onTrain}><Dumbbell size={16} aria-hidden="true" />{t("stat.train", { count: Math.min(training.positions, 10) })}</button>
            )}
            {onLearn && (stat.toWork || trainHere) && (
              <button type="button" className="secondary-button flaw-train" title={L("Rejouer la théorie de cette ouverture contre Stockfish, Galahad commente", "Play this opening's theory against Stockfish, with Galahad's comments")} onClick={() => onLearn(stat)}><BookOpen size={16} aria-hidden="true" />{L("Travailler cette ouverture", "Work on this opening")}</button>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** `training`: the opening that costs the most pawns, with its exercise positions. */
type TheoryExit = { line: string; positions: number; onTrain?: () => void };

export default function OpeningStats({ stats, training = null, theoryExit = null, onLearn }: { stats: OpeningStat[]; training?: Training | null; theoryExit?: TheoryExit | null; onLearn?: (stat: OpeningStat) => void }) {
  const { t } = useI18n();
  return (
    <section className="opening-stats">
      <h3>{t("opening.title")}</h3>
      {!stats.length ? (
        <p className="inspector-muted">{t("opening.empty")}</p>
      ) : (
        <>
          <OpeningList title={t("opening.white")} stats={stats.filter((stat) => stat.color === "w")} training={training} onLearn={onLearn} />
          <OpeningList title={t("opening.black")} stats={stats.filter((stat) => stat.color === "b")} training={training} onLearn={onLearn} />
          {theoryExit && (
            <div className="opening-exit">
              <p>{theoryExit.line}</p>
              {theoryExit.onTrain && theoryExit.positions > 0 && (
                <button type="button" className="secondary-button flaw-train exit-train" title={t("opening.exitTrainTitle", { count: Math.min(theoryExit.positions, 10) })} onClick={theoryExit.onTrain}><Dumbbell size={16} aria-hidden="true" />{t("opening.exitTrain", { count: Math.min(theoryExit.positions, 10) })}</button>
              )}
            </div>
          )}
          <p className="training-footnote">{t("opening.foot")}</p>
        </>
      )}
    </section>
  );
}
