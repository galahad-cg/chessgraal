import { useState } from "react";
import type { AccuracyTrend as Trend, WorstMove } from "../../lib/diagnostic";
import { classificationLabel, displayClassification, frenchSan } from "../../lib/reviewFormat";
import { round1 } from "../../lib/numbers";
import { shortDate, tr } from "../../i18n";
import { useI18n } from "../../hooks/useI18n";

const DIRECTION_TEXT = { better: "acc.dirBetter", stable: "acc.dirStable", worse: "acc.dirWorse" } as const;

const percent = (value: number) => tr("fmt.percent", { value: round1(value) });

/** Axis bounds, rounded to the ten, and ticks between them. */
function axis(values: number[]) {
  const low = Math.max(0, Math.floor((Math.min(...values) - 2) / 10) * 10);
  const high = Math.min(100, Math.ceil((Math.max(...values) + 2) / 10) * 10);
  const step = high - low > 40 ? 20 : 10;
  const ticks: number[] = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  return { low, high, ticks };
}

const worstText = (move: WorstMove) => `${move.moveNumber}${move.color === "w" ? "." : "…"} ${frenchSan(move.san)} (${classificationLabel(displayClassification(move)).toLowerCase()})`;

/** `onOpen`: opens the analysis of a point's game (click, Enter or Space), on its worst move if there is one. */
export default function AccuracyTrend({ trend, onOpen }: { trend: Trend | null; onOpen?: (gameId: string, ply?: number) => void }) {
  const { t } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  // Same card and eyebrow title as the other Progress sections (daily goal, weak point).
  const title = <span className="review-eyebrow">{t("acc.title").toLocaleUpperCase()}</span>;
  if (!trend) {
    return (
      <section className="training-progress-card accuracy-trend">
        {title}
        <p className="inspector-muted">{t("acc.empty")}</p>
      </section>
    );
  }
  const { points, windowSize, recent, previous, direction } = trend;
  const { low, high, ticks } = axis(points.map((point) => point.accuracy));
  const x = (index: number) => (points.length > 1 ? (index / (points.length - 1)) * 100 : 50);
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100;
  const shown = active === null ? null : points[active];
  const half = 50 / Math.max(1, points.length - 1);
  return (
    <section className={`training-progress-card accuracy-trend is-${direction}`}>
      {title}
      <div className="accuracy-trend-head">
        <p><strong>{percent(recent)}</strong> {t("acc.summary", { n: windowSize, previous: percent(previous) })}</p>
        <span className="theme-trend-badge">{t(DIRECTION_TEXT[direction])}</span>
      </div>
      <div className="accuracy-trend-legend" aria-hidden="true">
        <span><i className="accuracy-key-dot" />{t("acc.keyGame")}</span>
        <span><i className="accuracy-key-line" />{t("acc.keyAvg")}</span>
      </div>
      <div className="accuracy-chart">
        <div className="accuracy-plot" onMouseLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <div key={tick} className="accuracy-grid" style={{ top: `${y(tick)}%` }}><span>{tick}</span></div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={points.map((point, index) => `${x(index).toFixed(2)},${y(point.average).toFixed(2)}`).join(" ")} vectorEffect="non-scaling-stroke" />
          </svg>
          {active !== null && <div className="accuracy-cross" style={{ left: `${x(active)}%` }} />}
          {points.map((point, index) => (
            <span key={point.gameId} className={`accuracy-dot${index === active ? " active" : ""}`} style={{ left: `${x(index)}%`, top: `${y(point.accuracy)}%` }} />
          ))}
          {points.map((point, index) => (
            <span
              key={point.gameId}
              className={`accuracy-hit${onOpen ? " openable" : ""}`}
              tabIndex={0}
              role={onOpen ? "button" : "img"}
              aria-label={`${shortDate(point.timestamp)}, ${point.label} : ${percent(point.accuracy)}${onOpen ? `. ${t("acc.open")}` : ""}`}
              onClick={onOpen && (() => onOpen(point.gameId, point.worst?.ply))}
              onKeyDown={onOpen && ((event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onOpen(point.gameId, point.worst?.ply);
              })}
              style={{ left: `${Math.max(0, x(index) - half)}%`, right: `${Math.max(0, 100 - x(index) - half)}%` }}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            />
          ))}
          {shown && active !== null && (
            <div className={`accuracy-tip${x(active) >= 50 ? " flip" : ""}`} style={{ left: `${x(active)}%` }}>
              <strong>{percent(shown.accuracy)}</strong>
              <span>{shown.label}</span>
              <span>{shortDate(shown.timestamp)} · {t("acc.average", { value: percent(shown.average) })}</span>
              {shown.worst && <span className="accuracy-tip-worst">{t("acc.worst", { move: worstText(shown.worst) })}</span>}
              {onOpen && <span className="accuracy-tip-action">{shown.worst ? t("acc.clickReview") : t("acc.clickOpen")}</span>}
            </div>
          )}
        </div>
        <div className="accuracy-axis"><span>{shortDate(points[0].timestamp)}</span><span>{shortDate(points[points.length - 1].timestamp)}</span></div>
      </div>
      <p className="training-footnote">{t("acc.foot")}</p>
    </section>
  );
}
