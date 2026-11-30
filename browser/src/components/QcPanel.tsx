import { useState } from 'react';
import { CheckCircle2, Download, Play, RotateCcw, Trash2, XCircle } from 'lucide-react';
import type { ModelExport, ReferenceData } from '../types';
import { predictRisk } from '../lib/lightgbm.mjs';
import { downloadText, formatRisk, localTimestamp, toCsv } from '../lib/utils';
import { DailyStatusStrip, QcTrend } from './Charts';

type Props = { model: ModelExport; reference: ReferenceData };
type QcResult = { id: string; expected: number; observed: number; deviation: number; call: string; pass: boolean };
type HistoryEntry = { timestamp: string; passed: number; maxDeviation: number; status: string };
const historyKey = 'cwp-pneumonia-qc-history-v1';

function readHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(historyKey) ?? '[]') as HistoryEntry[];
  } catch {
    return [];
  }
}

export default function QcPanel({ model, reference }: Props) {
  const [results, setResults] = useState<QcResult[]>([]);
  const [lastRun, setLastRun] = useState('');
  const [showSimulation, setShowSimulation] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(readHistory);
  const tolerance = reference.qcSummary.tolerance;
  const maxDeviation = results.reduce((max, row) => Math.max(max, row.deviation), 0);
  const passed = results.filter((row) => row.pass).length;
  const allPass = results.length === 16 && passed === 16;

  function runQc() {
    const next = reference.qcLevels.map((level) => {
      const observed = predictRisk(model, level.inputs);
      const deviation = Math.abs(observed - level.expected);
      return {
        id: level.id,
        expected: level.expected,
        observed,
        deviation,
        call: observed >= model.threshold ? 'Positive' : 'Negative',
        pass: deviation <= tolerance
      };
    });
    const timestamp = localTimestamp();
    const max = next.reduce((value, row) => Math.max(value, row.deviation), 0);
    const entry: HistoryEntry = {
      timestamp,
      passed: next.filter((row) => row.pass).length,
      maxDeviation: max,
      status: next.every((row) => row.pass) ? 'IN CONTROL' : 'OUT OF CONTROL'
    };
    const nextHistory = [entry, ...history].slice(0, 8);
    localStorage.setItem(historyKey, JSON.stringify(nextHistory));
    setHistory(nextHistory);
    setResults(next);
    setLastRun(timestamp);
  }

  function exportCurrent() {
    const rows: unknown[][] = [
      ['Level', 'Scenario', 'Expected', 'Observed', 'Absolute deviation', 'Call', 'Status'],
      ...results.map((row) => {
        const level = reference.qcLevels.find((item) => item.id === row.id)!;
        return [row.id, level.scenario, row.expected, row.observed, row.deviation, row.call, row.pass ? 'PASS' : 'OUT OF CONTROL'];
      })
    ];
    downloadText('cwp-qc-panel-results.csv', toCsv(rows), 'text/csv;charset=utf-8');
  }

  function exportSimulation() {
    const rows: unknown[][] = [
      ['Day', 'QC level', 'Expected risk', 'Observed risk', 'Absolute deviation', 'Status', 'Incident'],
      ...reference.dailyLog.map((row) => [row.day, row.id, row.expected, row.observed, row.deviation, row.status, row.incident])
    ];
    downloadText('cwp-qc-90-day-simulation.csv', toCsv(rows), 'text/csv;charset=utf-8');
  }

  function clearHistory() {
    localStorage.removeItem(historyKey);
    setHistory([]);
  }

  return (
    <div className="qc-page">
      <section className="qc-command-bar">
        <div className="command-status">
          <span className="section-kicker">ALGORITHM STATUS</span>
          <strong className={allPass ? 'status-text pass' : 'status-text neutral'}>{results.length === 0 ? 'QC NOT RUN' : allPass ? 'IN CONTROL' : 'OUT OF CONTROL'}</strong>
        </div>
        <div><span className="section-kicker">LAST RUN</span><strong>{lastRun || 'Not executed in this browser'}</strong></div>
        <div><span className="section-kicker">LEVELS</span><strong>16 fixed inputs</strong></div>
        <div><span className="section-kicker">RULE</span><strong>|Δ| &gt; 1e−6 → OOC</strong></div>
        <button type="button" className="button primary" onClick={runQc}><Play size={16} />Run QC panel</button>
      </section>

      <section className="qc-table-section">
        <div className="section-heading">
          <div><span className="section-kicker">MULTI-PARAMETRIC ALGORITHM QC</span><h2>Locked-output verification</h2></div>
          <button type="button" className="button secondary" disabled={results.length === 0} onClick={exportCurrent}><Download size={16} />Export current run</button>
        </div>
        <div className="table-wrap">
          <table className="data-table qc-table">
            <thead><tr><th>Level</th><th>Scenario</th><th>Expected</th><th>Observed</th><th>Deviation</th><th>Call</th><th>Status</th></tr></thead>
            <tbody>
              {reference.qcLevels.map((level) => {
                const row = results.find((item) => item.id === level.id);
                return (
                  <tr key={level.id}>
                    <td className="mono strong">{level.id}</td>
                    <td>{level.scenario}</td>
                    <td className="mono">{formatRisk(level.expected)}</td>
                    <td className="mono">{row ? formatRisk(row.observed) : '—'}</td>
                    <td className="mono">{row ? row.deviation < tolerance ? '< 1e−6' : row.deviation.toFixed(6) : '—'}</td>
                    <td>{row?.call ?? '—'}</td>
                    <td>{row ? <span className={row.pass ? 'table-status pass' : 'table-status fail'}>{row.pass ? <CheckCircle2 size={14} /> : <XCircle size={14} />}{row.pass ? 'PASS' : 'OOC'}</span> : <span className="table-status neutral">NOT RUN</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {results.length > 0 && <div className={allPass ? 'qc-summary-banner pass' : 'qc-summary-banner fail'}>{passed}/16 levels within tolerance · maximum absolute deviation {maxDeviation.toExponential(3)}</div>}
      </section>

      <section className="simulation-section">
        <div className="section-heading">
          <div><span className="section-kicker">IN SILICO VERIFICATION</span><h2>Ninety-day simulated daily run</h2></div>
          <div className="button-row">
            <button type="button" className="button primary" onClick={() => setShowSimulation(true)}><RotateCcw size={16} />Replay simulation</button>
            <button type="button" className="button secondary" onClick={exportSimulation}><Download size={16} />Export 1,440 records</button>
          </div>
        </div>
        {!showSimulation ? (
          <div className="simulation-empty">
            <p>Replay the validated computer simulation with an uncontrolled model refit on days 66–72. This is a simulation replay, not a live clinical monitoring record.</p>
          </div>
        ) : (
          <>
            <DailyStatusStrip dailyLog={reference.dailyLog} />
            <div className="day-strip-legend"><span>Day 1</span><span><i className="legend-pass" />{reference.qcSummary.baseline_days_in_control} unaffected days in control <i className="legend-fail" />{reference.qcSummary.incident_days_detected} incident days detected</span><span>Day 90</span></div>
            <div className="incident-grid">
              <article className="incident-item">
                <span className="incident-days">DAYS 66–72 · UNCONTROLLED REFIT</span>
                <strong>16/16 levels out of control</strong>
                <p>Maximum deviation {reference.qcSummary.uncontrolled_refit.max_abs_deviation.toFixed(10)}; classification flips in {reference.qcSummary.uncontrolled_refit.flip_ids.join(' and ')}. Detected on the first injected day.</p>
              </article>
            </div>
            <div className="qc-trend-grid">
              {reference.qcLevels.map((level) => <QcTrend key={level.id} level={level} dailyLog={reference.dailyLog} tolerance={tolerance} />)}
            </div>
          </>
        )}
      </section>

      <section className="history-section">
        <div className="section-heading">
          <div><span className="section-kicker">BROWSER-LOCAL AUDIT TRAIL</span><h2>Recent manual QC runs</h2></div>
          <button type="button" className="button secondary" disabled={history.length === 0} onClick={clearHistory}><Trash2 size={16} />Clear history</button>
        </div>
        {history.length === 0 ? <p className="muted-copy">No manual runs recorded. Run the 16-level panel to create a local audit entry.</p> : (
          <div className="history-list">
            {history.map((entry, index) => <div className="history-row" key={`${entry.timestamp}-${index}`}><span>{entry.timestamp}</span><span>{entry.passed}/16 passed</span><span>max |Δ| {entry.maxDeviation.toExponential(2)}</span><strong className={entry.status === 'IN CONTROL' ? 'status-text pass' : 'status-text fail'}>{entry.status}</strong></div>)}
          </div>
        )}
        <p className="privacy-note">Manual run history is stored only in this browser. It is not synchronized across devices and is removed when browser data are cleared.</p>
      </section>
    </div>
  );
}
