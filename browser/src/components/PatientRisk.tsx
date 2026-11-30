import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { ModelExport, PredictionResult, ReferenceData } from '../types';
import { explainRaw, predictRisk } from '../lib/lightgbm.mjs';
import { downloadText, formatNumber, formatRisk, localTimestamp, rawFromRisk, toCsv } from '../lib/utils';
import { CohortHistogram, ShapWaterfall } from './Charts';

type Props = { model: ModelExport; reference: ReferenceData };
type Group = 'Biochemistry & proteins' | 'Lipids & lipoproteins' | 'Hematology';
const groups: Group[] = ['Biochemistry & proteins', 'Lipids & lipoproteins', 'Hematology'];

function medianInputs(reference: ReferenceData) {
  return Object.fromEntries(reference.features.map((feature) => [feature.name, String(Number(feature.median.toPrecision(12)))]));
}

export default function PatientRisk({ model, reference }: Props) {
  const [inputs, setInputs] = useState<Record<string, string>>(() => medianInputs(reference));
  const [scenario, setScenario] = useState('QC09');
  const [group, setGroup] = useState<Group>(groups[0]);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [error, setError] = useState('');
  const resultsRef = useRef<HTMLElement>(null);

  const visibleFeatures = useMemo(() => reference.features.filter((feature) => feature.group === group), [group, reference]);

  function changeInput(name: string, value: string) {
    setInputs((current) => ({ ...current, [name]: value }));
    setResult(null);
    setError('');
  }

  function loadScenario(id: string) {
    setScenario(id);
    if (!id) return;
    const level = reference.qcLevels.find((item) => item.id === id);
    if (!level) return;
    setInputs(Object.fromEntries(reference.features.map((feature, index) => [
      feature.name,
      level.inputs[index] === null ? '' : String(level.inputs[index])
    ])));
    setResult(null);
    setError('');
  }

  function runPrediction() {
    const values: Array<number | null> = [];
    for (const feature of reference.features) {
      const text = inputs[feature.name]?.trim() ?? '';
      if (text === '') {
        values.push(null);
      } else {
        const value = Number(text);
        if (!Number.isFinite(value)) {
          setError(`${feature.name} must be numeric or left blank for missing.`);
          setResult(null);
          return;
        }
        values.push(value);
      }
    }
    const explanation = explainRaw(model, values);
    const risk = predictRisk(model, values);
    const outOfRange = reference.features.filter((feature, index) => {
      const value = values[index];
      return value !== null && (value < feature.min || value > feature.max);
    }).map((feature) => feature.name);
    setResult({
      risk,
      raw: explanation.raw,
      baseValue: explanation.baseValue,
      contributions: explanation.contributions,
      values,
      missingCount: values.filter((value) => value === null).length,
      outOfRange
    });
    setError('');
    requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultsRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function reset() {
    setInputs(medianInputs(reference));
    setScenario('QC09');
    setResult(null);
    setError('');
  }

  function clear() {
    setInputs(Object.fromEntries(reference.features.map((feature) => [feature.name, ''])));
    setScenario('');
    setResult(null);
    setError('');
  }

  function exportResult() {
    if (!result) return;
    const rows: unknown[][] = [
      ['CWP pneumonia model — research-use result'],
      ['Generated', localTimestamp()],
      ['Model', 'Locked LightGBM, 400 trees'],
      ['Threshold', model.threshold],
      ['Predicted risk', result.risk],
      ['Model call', result.risk >= model.threshold ? 'Positive' : 'Negative'],
      ['Raw decision score', result.raw],
      ['SHAP base value', result.baseValue],
      ['Missing inputs', result.missingCount],
      [],
      ['Feature', 'Full name', 'Input', 'Unit', 'SHAP contribution to raw score'],
      ...reference.features.map((feature, index) => [
        feature.name, feature.label, result.values[index], feature.unit, result.contributions[index]
      ])
    ];
    downloadText('cwp-pneumonia-prediction.csv', toCsv(rows), 'text/csv;charset=utf-8');
  }

  return (
    <div className="patient-layout">
      <section className="input-panel" aria-labelledby="input-title">
        <div className="section-heading compact-heading">
          <div>
            <span className="section-kicker">CLINICAL DATA ENTRY</span>
            <h2 id="input-title">Routine laboratory vector</h2>
          </div>
          <span className="feature-count">63 features</span>
        </div>
        <label className="field-label" htmlFor="scenario">Load a fixed QC scenario</label>
        <select id="scenario" className="scenario-select" value={scenario} onChange={(event) => loadScenario(event.target.value)}>
          <option value="">— select a scenario —</option>
          {reference.qcLevels.map((level) => <option key={level.id} value={level.id}>{level.id} · {level.scenario}</option>)}
        </select>
        <div className="group-tabs" role="tablist" aria-label="Laboratory feature groups">
          {groups.map((item) => (
            <button key={item} type="button" role="tab" aria-selected={group === item} className={group === item ? 'group-tab active' : 'group-tab'} onClick={() => setGroup(item)}>
              {item === 'Biochemistry & proteins' ? 'Biochemistry' : item === 'Lipids & lipoproteins' ? 'Lipids' : 'Hematology'}
              <span>{reference.features.filter((feature) => feature.group === item).length}</span>
            </button>
          ))}
        </div>
        <div className="input-grid" role="tabpanel">
          {visibleFeatures.map((feature) => {
            const value = inputs[feature.name] ?? '';
            const numeric = value.trim() === '' ? null : Number(value);
            const outside = numeric !== null && Number.isFinite(numeric) && (numeric < feature.min || numeric > feature.max);
            return (
              <label className={outside ? 'lab-field outside-range' : 'lab-field'} key={feature.name} title={`${feature.label}; development-set observed range ${feature.min}–${feature.max} ${feature.unit}`}>
                <span className="lab-field-top"><strong>{feature.name}</strong><span>{feature.unit}</span></span>
                <span className="lab-full-name">{feature.label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={value}
                  placeholder="Missing"
                  aria-label={`${feature.name} (${feature.unit})`}
                  onChange={(event) => changeInput(feature.name, event.target.value)}
                />
                <span className="range-text">Observed {formatNumber(feature.min, 3)}–{formatNumber(feature.max, 3)}</span>
              </label>
            );
          })}
        </div>
        <p className="input-note">Blank fields remain missing and follow the locked model’s native missing-value branches. Values outside the observed range are flagged, not truncated.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="button-row input-actions">
          <button type="button" className="button primary" onClick={runPrediction}><Play size={16} />Run prediction</button>
          <button type="button" className="button secondary" onClick={reset}><RotateCcw size={16} />Medians</button>
          <button type="button" className="button icon-button" onClick={clear} title="Clear all inputs" aria-label="Clear all inputs"><Trash2 size={16} /></button>
        </div>
      </section>

      <section className="results-column" aria-live="polite" ref={resultsRef}>
        {!result ? (
          <div className="empty-result">
            <span className="section-kicker">PATIENT RISK</span>
            <h2>Ready for locked-model inference</h2>
            <p>The cohort-median scenario is loaded. Edit any of the 63 fields, then run prediction to obtain the pneumonia predicted risk, threshold call, cohort context, and exact case-level SHAP decomposition.</p>
            <dl className="empty-specs">
              <div><dt>Model</dt><dd>LightGBM · 400 trees</dd></div>
              <div><dt>Risk cutoff</dt><dd>{model.threshold.toFixed(4)}</dd></div>
              <div><dt>Missing data</dt><dd>Native LightGBM handling</dd></div>
            </dl>
          </div>
        ) : (
          <>
            <div className="risk-panel">
              <div>
                <span className="section-kicker">PREDICTED RISK OF PNEUMONIA</span>
                <div className="risk-value">{result.risk < 0.001 ? result.risk.toExponential(3) : result.risk.toFixed(4)}</div>
                <div className="raw-score">DECISION SCORE {result.raw.toFixed(3)} · BASE {result.baseValue.toFixed(3)}</div>
              </div>
              <div className="call-block">
                <span className={result.risk >= model.threshold ? 'call-badge positive' : 'call-badge negative'}>{result.risk >= model.threshold ? 'POSITIVE' : 'NEGATIVE'}</span>
                <span className="cutoff-label">CUTOFF {model.threshold.toFixed(4)}</span>
              </div>
            </div>
            <div className="result-meta">
              <span>{63 - result.missingCount}/63 measured</span>
              <span>{result.missingCount} missing</span>
              <button type="button" className="text-button" onClick={exportResult}><Download size={15} />Export result</button>
            </div>
            {result.outOfRange.length > 0 && (
              <div className="range-warning" role="status"><AlertTriangle size={17} /><span>Outside development-set observed range: {result.outOfRange.join(', ')}. Values were retained unchanged.</span></div>
            )}
            <div className="result-section">
              <div className="section-heading">
                <div><span className="section-kicker">COHORT CONTEXT</span><h3>Position within 1,446 study admissions</h3></div>
                <span className="legend"><i className="legend-dev" />Development <i className="legend-val" />Validation</span>
              </div>
              <div className="chart-scroll"><CohortHistogram development={reference.cohortHistogram.development} validation={reference.cohortHistogram.validation} risk={result.risk} threshold={model.threshold} /></div>
            </div>
            <div className="result-section">
              <div className="section-heading">
                <div><span className="section-kicker">CASE-LEVEL EXPLANATION</span><h3>Exact additive SHAP decomposition</h3></div>
                <span className="legend"><i className="legend-positive" />higher score <i className="legend-negative" />lower score</span>
              </div>
              <div className="chart-scroll"><ShapWaterfall baseValue={result.baseValue} contributions={result.contributions} values={result.values} features={reference.features} raw={result.raw} threshold={model.threshold} /></div>
              <p className="chart-note">Contributions are expressed on the raw log-odds scale. Base value plus all 63 feature contributions equals the decision score; the threshold corresponds to {rawFromRisk(model.threshold).toFixed(3)} on this scale. SHAP describes model behavior, not independent clinical risk factors.</p>
            </div>
            <div className="additive-check">Additive check: {result.baseValue.toFixed(6)} + Σ SHAP = {result.raw.toFixed(6)} · risk = {formatRisk(result.risk)}</div>
          </>
        )}
      </section>
    </div>
  );
}
