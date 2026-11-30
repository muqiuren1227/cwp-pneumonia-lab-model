import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { ModelExport, ReferenceData } from '../types';
import { downloadText, formatNumber, toCsv } from '../lib/utils';

type Props = { model: ModelExport; reference: ReferenceData };

export default function ModelSpec({ model, reference }: Props) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => reference.features.filter((feature) => `${feature.name} ${feature.label} ${feature.unit}`.toLowerCase().includes(query.toLowerCase())), [query, reference]);
  const metrics = reference.validationMetrics;

  function exportDictionary() {
    const rows: unknown[][] = [
      ['Order', 'Feature', 'Full name', 'Group', 'Unit', 'Minimum', 'Q1', 'Median', 'Q3', 'Maximum', 'Missing n (development)'],
      ...reference.features.map((feature, index) => [index + 1, feature.name, feature.label, feature.group, feature.unit, feature.min, feature.q1, feature.median, feature.q3, feature.max, feature.missing])
    ];
    downloadText('cwp-feature-dictionary.csv', toCsv(rows), 'text/csv;charset=utf-8');
  }

  return (
    <div className="spec-page">
      <section className="spec-grid">
        <article className="spec-block">
          <span className="section-kicker">LOCKED MODEL</span>
          <h2>LightGBM deployment specification</h2>
          <dl className="spec-list">
            <div><dt>Algorithm / library</dt><dd>LightGBM 4.6.0</dd></div>
            <div><dt>Input vector</dt><dd>63 continuous laboratory features</dd></div>
            <div><dt>Ensemble</dt><dd>400 trees · 31 leaves</dd></div>
            <div><dt>Learning rate</dt><dd>0.05</dd></div>
            <div><dt>Minimum child samples</dt><dd>10</dd></div>
            <div><dt>Maximum depth</dt><dd>−1 (unrestricted)</dd></div>
            <div><dt>Feature / row subsampling</dt><dd>1.0 / 1.0</dd></div>
            <div><dt>L2 regularization</dt><dd>1.0</dd></div>
            <div><dt>Class weighting</dt><dd>Balanced</dd></div>
            <div><dt>Random seed</dt><dd>{model.seed}</dd></div>
            <div><dt>Missing inputs</dt><dd>Native branches · no imputation</dd></div>
            <div><dt>Classification threshold</dt><dd>{model.threshold.toFixed(10)}</dd></div>
          </dl>
          <button type="button" className="button secondary" onClick={() => downloadText('cwp-locked-lightgbm.json', JSON.stringify(model), 'application/json')}><Download size={16} />Download locked model JSON</button>
        </article>
        <article className="spec-block">
          <span className="section-kicker">VALIDATION CONTEXT</span>
          <h2>Cross-campus performance</h2>
          <div className="metric-matrix">
            <div><span>ROC-AUC</span><strong>{metrics.rocAuc.toFixed(3)}</strong></div>
            <div><span>PR-AUC</span><strong>{metrics.prAuc.toFixed(3)}</strong></div>
            <div><span>Sensitivity</span><strong>{metrics.sensitivity.toFixed(3)}</strong></div>
            <div><span>Specificity</span><strong>{metrics.specificity.toFixed(3)}</strong></div>
          </div>
          <p className="spec-copy">Development: wards 3 and 17, 1,143 admissions and 143 pneumonia events. Cross-campus validation: ward 4, 303 admissions and 62 events. Metrics use the frozen threshold of {model.threshold.toFixed(4)}.</p>
          <p className="spec-copy">The web module reproduces the locked model; it does not re-estimate performance. Calibration and decision-curve findings are reported in the manuscript.</p>
          <div className="hash-block"><span>MODEL SHA-256</span><code>{reference.qcSummary.model_sha256}</code></div>
        </article>
      </section>

      <section className="spec-block qc-spec-block">
        <span className="section-kicker">ALGORITHM QC CONTRACT</span>
        <h2>Fixed inputs, fixed targets, fixed tolerance</h2>
        <div className="qc-contract">
          <div><span>Panel</span><strong>16 levels</strong><p>Seven de-identified real-case vectors and nine synthetic probes.</p></div>
          <div><span>Output range</span><strong>0.000026–0.999692</strong><p>Low, threshold-adjacent, intermediate, high, and missing-data scenarios.</p></div>
          <div><span>Acceptance rule</span><strong>|Δ| ≤ 0.000001</strong><p>Any larger deviation from the locked risk target is out of control.</p></div>
          <div><span>Implementation check</span><strong>1.11 × 10⁻¹⁶</strong><p>Maximum browser-versus-reference risk-score difference across 1,446 cases and 16 QC levels.</p></div>
        </div>
      </section>

      <section className="dictionary-section">
        <div className="section-heading">
          <div><span className="section-kicker">FEATURE DICTIONARY</span><h2>Input order, units, and observed ranges</h2></div>
          <button type="button" className="button secondary" onClick={exportDictionary}><Download size={16} />Export dictionary</button>
        </div>
        <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search abbreviation, name, or unit" aria-label="Search feature dictionary" /><span>{filtered.length}/63</span></label>
        <div className="table-wrap">
          <table className="data-table dictionary-table">
            <thead><tr><th>Order</th><th>Feature</th><th>Full name</th><th>Group</th><th>Unit</th><th>Median</th><th>Observed range</th><th>Missing n</th></tr></thead>
            <tbody>{filtered.map((feature) => {
              const order = reference.features.findIndex((item) => item.name === feature.name) + 1;
              return <tr key={feature.name}><td>{order}</td><td className="mono strong">{feature.name}</td><td>{feature.label}</td><td>{feature.group}</td><td>{feature.unit}</td><td className="mono">{formatNumber(feature.median, 4)}</td><td className="mono">{formatNumber(feature.min, 3)}–{formatNumber(feature.max, 3)}</td><td>{feature.missing}</td></tr>;
            })}</tbody>
          </table>
        </div>
        {filtered.length === 0 && <p className="muted-copy">No features match this search.</p>}
      </section>
    </div>
  );
}
