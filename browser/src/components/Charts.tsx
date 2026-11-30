import type { DailyQcRecord, FeatureMeta, QcLevel } from '../types';
import { formatNumber, formatRisk, rawFromRisk } from '../lib/utils';

type HistogramProps = {
  development: number[];
  validation: number[];
  risk: number;
  threshold: number;
};

export function CohortHistogram({ development, validation, risk, threshold }: HistogramProps) {
  const width = 760;
  const height = 190;
  const left = 44;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const bins = development.length;
  const dev = development;
  const val = validation;
  const maxCount = Math.max(...dev, ...val, 1);
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const x = (p: number) => left + Math.max(0, Math.min(1, p)) * plotW;
  const y = (n: number) => top + plotH - (n / maxCount) * plotH;
  const barW = plotW / bins / 2 - 0.7;
  return (
    <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Cohort predicted risk distribution">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={left} x2={width - right} y1={y(maxCount * v)} y2={y(maxCount * v)} className="grid-line" />
          <text x={left - 8} y={y(maxCount * v) + 4} textAnchor="end" className="axis-text">{Math.round(maxCount * v)}</text>
        </g>
      ))}
      {dev.map((n, i) => {
        const bx = left + (i / bins) * plotW;
        return <rect key={`d${i}`} x={bx} y={y(n)} width={Math.max(0.5, barW)} height={top + plotH - y(n)} className="histogram-dev" />;
      })}
      {val.map((n, i) => {
        const bx = left + (i / bins) * plotW + barW + 1.4;
        return <rect key={`v${i}`} x={bx} y={y(n)} width={Math.max(0.5, barW)} height={top + plotH - y(n)} className="histogram-val" />;
      })}
      <line x1={x(threshold)} x2={x(threshold)} y1={top} y2={top + plotH} className="threshold-line" />
      <text x={x(threshold) + 5} y={top + 12} className="threshold-text">cutoff {threshold.toFixed(4)}</text>
      <line x1={x(risk)} x2={x(risk)} y1={top - 4} y2={top + plotH} className="case-line" />
      <text x={Math.min(width - 96, Math.max(left + 4, x(risk) + 6))} y={top + 28} className="case-text">this case {formatRisk(risk)}</text>
      {[0, 0.25, 0.5, 0.75, 1].map((v) => <text key={v} x={x(v)} y={height - 15} textAnchor="middle" className="axis-text">{v.toFixed(2)}</text>)}
      <text x={left} y={height - 1} className="axis-text">Predicted risk</text>
    </svg>
  );
}

type WaterfallProps = {
  baseValue: number;
  contributions: number[];
  values: Array<number | null>;
  features: FeatureMeta[];
  raw: number;
  threshold: number;
};

export function ShapWaterfall({ baseValue, contributions, values, features, raw, threshold }: WaterfallProps) {
  const top = contributions
    .map((value, index) => ({ value, index }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 10);
  const used = new Set(top.map((item) => item.index));
  const remainder = contributions.reduce((sum, value, index) => used.has(index) ? sum : sum + value, 0);
  const items = [...top, { value: remainder, index: -1 }];
  let cursor = baseValue;
  const rows = items.map((item) => {
    const start = cursor;
    cursor += item.value;
    return { ...item, start, end: cursor };
  });
  const thresholdRaw = rawFromRisk(threshold);
  const valuesForScale = [baseValue, raw, thresholdRaw, ...rows.flatMap((row) => [row.start, row.end])];
  let min = Math.min(...valuesForScale);
  let max = Math.max(...valuesForScale);
  const padding = Math.max(0.2, (max - min) * 0.06);
  min -= padding;
  max += padding;
  const width = 820;
  const rowH = 32;
  const height = rows.length * rowH + 76;
  const left = 226;
  const right = 70;
  const topPad = 28;
  const plotW = width - left - right;
  const x = (v: number) => left + ((v - min) / (max - min)) * plotW;
  return (
    <svg className="chart-svg waterfall" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Exact SHAP additive decomposition">
      <line x1={x(baseValue)} x2={x(baseValue)} y1={12} y2={height - 42} className="base-line" />
      <line x1={x(thresholdRaw)} x2={x(thresholdRaw)} y1={12} y2={height - 42} className="threshold-line" />
      <text x={x(baseValue)} y={14} textAnchor="middle" className="axis-text">base {baseValue.toFixed(3)}</text>
      {rows.map((row, i) => {
        const y = topPad + i * rowH;
        const feature = row.index >= 0 ? features[row.index] : null;
        const value = row.index >= 0 ? values[row.index] : null;
        const name = feature ? feature.name : `Other ${features.length - 10} features`;
        const input = feature ? (value === null ? 'missing' : `${formatNumber(value, 3)} ${feature.unit}`) : 'combined contribution';
        const x1 = x(Math.min(row.start, row.end));
        const x2 = x(Math.max(row.start, row.end));
        return (
          <g key={`${name}-${i}`}>
            <text x={8} y={y + 10} className="waterfall-label">{name}</text>
            <text x={8} y={y + 23} className="waterfall-value">{input}</text>
            <line x1={x(row.start)} x2={x(row.end)} y1={y + 15} y2={y + 15} className={row.value >= 0 ? 'waterfall-link positive-link' : 'waterfall-link negative-link'} />
            <rect x={x1} y={y + 7} width={Math.max(1.2, x2 - x1)} height={16} className={row.value >= 0 ? 'waterfall-positive' : 'waterfall-negative'} />
            <text x={row.value >= 0 ? x2 + 6 : x1 - 6} y={y + 19} textAnchor={row.value >= 0 ? 'start' : 'end'} className={row.value >= 0 ? 'contribution-positive' : 'contribution-negative'}>
              {row.value >= 0 ? '+' : ''}{row.value.toFixed(3)}
            </text>
          </g>
        );
      })}
      <line x1={x(raw)} x2={x(raw)} y1={height - 48} y2={height - 30} className="decision-line" />
      <text x={width - 6} y={height - 26} textAnchor="end" className="decision-text">decision {raw.toFixed(3)} → risk = {formatRisk(1 / (1 + Math.exp(-raw)))}</text>
    </svg>
  );
}

export function DailyStatusStrip({ dailyLog }: { dailyLog: DailyQcRecord[] }) {
  const days = Array.from({ length: 90 }, (_, i) => i + 1);
  return (
    <div className="status-strip" role="img" aria-label="Ninety-day quality control status strip">
      {days.map((day) => {
        const failed = dailyLog.some((row) => row.day === day && row.status !== 'In control');
        return <span key={day} className={failed ? 'day-cell day-fail' : 'day-cell day-pass'} title={`Day ${day}: ${failed ? 'out of control' : 'in control'}`} />;
      })}
    </div>
  );
}

export function QcTrend({ level, dailyLog, tolerance }: { level: QcLevel; dailyLog: DailyQcRecord[]; tolerance: number }) {
  const data = dailyLog.filter((row) => row.id === level.id);
  const width = 300;
  const height = 112;
  const left = 12;
  const right = 12;
  const top = 24;
  const bottom = 22;
  const observed = data.map((row) => row.observed);
  let min = Math.min(level.expected, ...observed);
  let max = Math.max(level.expected, ...observed);
  const pad = Math.max(0.0002, (max - min) * 0.12, Math.abs(level.expected) * 0.01);
  min = Math.max(0, min - pad);
  max = Math.min(1, max + pad);
  if (max === min) max = min + 0.001;
  const x = (day: number) => left + ((day - 1) / 89) * (width - left - right);
  const y = (p: number) => top + (1 - (p - min) / (max - min)) * (height - top - bottom);
  const points = data.map((row) => `${x(row.day)},${y(row.observed)}`).join(' ');
  const failures = data.filter((row) => row.deviation > tolerance);
  return (
    <div className="qc-trend">
      <div className="qc-trend-head"><strong>{level.id}</strong><span>{formatNumber(level.expected, 6)}</span></div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${level.id} ninety-day quality control trend`}>
        <rect x={x(66)} y={top} width={x(72) - x(66)} height={height - top - bottom} className="incident-band" />
        <line x1={left} x2={width - right} y1={y(level.expected)} y2={y(level.expected)} className="qc-target" />
        <polyline points={points} className="qc-observed" />
        {failures.map((row) => (
          <g key={row.day}>
            <line x1={x(row.day) - 2.5} x2={x(row.day) + 2.5} y1={y(row.observed) - 2.5} y2={y(row.observed) + 2.5} className="qc-failure" />
            <line x1={x(row.day) + 2.5} x2={x(row.day) - 2.5} y1={y(row.observed) - 2.5} y2={y(row.observed) + 2.5} className="qc-failure" />
          </g>
        ))}
        <text x={left} y={height - 7} className="axis-text">1</text>
        <text x={width / 2} y={height - 7} textAnchor="middle" className="axis-text">45</text>
        <text x={width - right} y={height - 7} textAnchor="end" className="axis-text">90 days</text>
      </svg>
    </div>
  );
}
