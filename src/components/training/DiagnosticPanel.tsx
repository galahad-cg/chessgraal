import { useState, type ReactNode } from "react";
import { Dumbbell, Play } from "lucide-react";
import type { Diagnosis, Weakness, WeaknessId } from "../../lib/diagnostic";
import { frenchSan } from "../../lib/reviewFormat";
import { formatNumber } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";
import { L } from "../../lib/hints/core";
import type { ReviewMove } from "../../lib/types";
import "./DiagnosticPanel.css";
import { SegmentedControl } from "../SegmentedControl";
import type { DrawingId } from "./drawings";
import { ThemePicture } from "./ThemePicture";

/** The object of each weakness, the one of its theme or workshop when it has one. */
const WEAKNESS_PICTURE: Record<WeaknessId, DrawingId> = { safety: "hanging", "missed-mate": "mate", calculation: "puzzle", conversion: "advantage", opening: "opening", endgame: "endgame" };

type Props = {
  diagnosis: Diagnosis;
  /** True during a training session: we do not change exercise along the way. */
  busy: boolean;
  /** “Ta Défense Philidor te coûte 0.6 pion en moyenne”: the costliest opening, or null. */
  openingCost?: string | null;
  /** Line about the opening where you most often leave theory with a mistake. */
  theoryExit?: string | null;
  /** Line about the type of endgame that costs the most pawns. */
  endgameCost?: string | null;
  /** Number of positions to work on for the first weakness (0: no button). */
  trainCount?: number;
  onTrain?: (id: WeaknessId) => void;
  onOpenMove: (move: ReviewMove) => void;
  /** Flat views under the summary (openings, endgames, themes, mistakes): only one visible at a time. */
  views?: { id: string; label: string; content: ReactNode }[];
};

/** A sentence on the evolution of big mistakes per game, or null while there are not enough games to compare. */
function trendSentence(diagnosis: Diagnosis): string | null {
  const { trend } = diagnosis;
  if (!trend) return null;
  const recent = formatNumber(trend.recent.severePerGame);
  const previous = formatNumber(trend.previous.severePerGame);
  if (trend.direction === "better") return L(`Tes grosses erreurs reculent : ${recent} par partie, contre ${previous} avant.`, `Your big mistakes are going down: ${recent} per game, against ${previous} before.`);
  if (trend.direction === "worse") return L(`Tes grosses erreurs augmentent : ${recent} par partie, contre ${previous} avant.`, `Your big mistakes are going up: ${recent} per game, against ${previous} before.`);
  return L(`Stable : ${recent} grosse(s) erreur(s) par partie.`, `Steady: ${recent} big mistake(s) per game.`);
}

export default function DiagnosticPanel({ diagnosis, busy, openingCost = null, theoryExit = null, endgameCost = null, trainCount = 0, onTrain, onOpenMove, views = [] }: Props) {
  const { t } = useI18n();
  const [view, setView] = useState("");

  function renderExamples(weakness: Weakness, count: number) {
    if (weakness.examples.length === 0) return null;
    return (
      <ul className="dx-examples">
        {weakness.examples.slice(0, count).map((example) => {
          // The exercise compares the answer to an engine reference: without it, it is impossible to offer it.
          const playable = Boolean(example.move.bestUci || example.move.pv?.[0]);
          return (
            <li key={`${example.gameId}-${example.move.ply}`}>
              <span><strong>{example.gameLabel}</strong><br />{frenchSan(example.note)}</span>
              <button
                type="button"
                className="secondary-button"
                disabled={busy || !playable}
                title={playable ? undefined : t("dx.noEngineMove")}
                onClick={() => onOpenMove(example.move)}
              ><Play size={16} aria-hidden="true" />{t("dx.replay")}</button>
            </li>
          );
        })}
      </ul>
    );
  }

  const hasGames = diagnosis.analyzedGames > 0;
  const reliable = diagnosis.status === "ok";
  const [priority] = diagnosis.weaknesses;
  const trend = trendSentence(diagnosis);
  const shownView = views.find((item) => item.id === view) ?? views[0] ?? null;

  return (
    <div className="dx-panel">
      <div>
        <h3>{diagnosis.playerName ? t("dx.title", { name: diagnosis.playerName }) : t("dx.titleAnon")}</h3>
        <p className="inspector-muted">
          {hasGames
            ? t("dx.summary", { games: diagnosis.analyzedGames, moves: diagnosis.analyzedMoves })
            : t(diagnosis.playerName ? "dx.noGames" : "dx.noPlayer")}
        </p>
      </div>

      {!reliable && (
        <section className="dx-notice" role="note">
          <strong>{t("dx.insufficient")}</strong>
          {/* The first step says why there is not enough data; the how-to steps stay folded so the figures below are not pushed off screen. */}
          <p>{diagnosis.protocol[0]}</p>
          {diagnosis.protocol.length > 1 && (
            <details>
              <summary>{t("dx.protocol")}</summary>
              <ol start={2}>{diagnosis.protocol.slice(1).map((step) => <li key={step}>{step}</li>)}</ol>
            </details>
          )}
        </section>
      )}

      {hasGames && diagnosis.accuracy !== null && (
        <section className="dx-verdict">
          <strong>{diagnosis.accuracy} %</strong>
          <div>
            <span>{L("de précision moyenne", "average accuracy")}</span>
            {reliable && trend && <p>{trend}</p>}
          </div>
        </section>
      )}

      {hasGames && (
        <section>
          <h4>{reliable ? L("Ta priorité", "Your priority") : t("dx.provisional")}</h4>
          {priority ? (
            <article className="dx-weakness" key={priority.id}>
              <header>
                <ThemePicture id={WEAKNESS_PICTURE[priority.id]} />
                <h4>{priority.title}</h4>
                <span className={`dx-chip is-${priority.status}`}>{priority.status === "recurrent" ? t("dx.recurrent") : t("dx.watch")}</span>
              </header>
              <p className="dx-summary">{priority.summary}</p>
              {priority.id === "opening" && openingCost && <p className="dx-summary"><strong>{openingCost}.</strong> {t("dx.openingNote")}</p>}
              {priority.id === "opening" && theoryExit && <p className="dx-summary">{theoryExit}</p>}
              {priority.id === "endgame" && endgameCost && <p className="dx-summary"><strong>{endgameCost}.</strong> {t("dx.endgameNote")}</p>}
              <p className="dx-rule"><strong>{t("dx.remember")}</strong> {priority.rule}</p>
              {renderExamples(priority, 1)}
              {onTrain && trainCount > 0 && (
                <button type="button" className="secondary-button dx-train" disabled={busy} onClick={() => onTrain(priority.id)}>
                  <Dumbbell size={16} aria-hidden="true" />{L("S’entraîner", "Train")} · {Math.min(trainCount, 10)}
                </button>
              )}
            </article>
          ) : (
            <p className="inspector-muted">{t("dx.noWeakness")}</p>
          )}
        </section>
      )}

      {shownView && (
        <section className="dx-views">
          <SegmentedControl label={L("Détail", "Details")} value={shownView.id} onChange={setView} options={views.map((item) => ({ value: item.id, label: item.label }))} />
          <div className="dx-view">{shownView.content}</div>
        </section>
      )}
    </div>
  );
}
