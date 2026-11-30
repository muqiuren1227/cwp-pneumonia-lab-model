#!/usr/bin/env python3
"""Reproduce the deterministic 90-day algorithm-QC computer simulation.

Days 1–90 use repeated locked-model inference. On days 66–72, the locked outputs
are replaced by the archived outputs of the simulated uncontrolled refit. The
refit outputs are fixed numerical fixtures, not patient data and not a claim of
live LIS monitoring. The script recomputes all deviations, statuses, day-level
detections, and threshold-call flips, then compares them with the archived log.
"""
from pathlib import Path
import argparse
import hashlib
import json

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output-dir', type=Path, default=ROOT / 'simulation/results/reproduced')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

metadata = json.loads((ROOT / 'model/frozen_analysis.json').read_text())
levels = pd.read_csv(ROOT / 'qc/qc_levels.csv')
inputs = pd.read_csv(ROOT / 'qc/qc_panel_inputs.csv')
fault = pd.read_csv(ROOT / 'simulation/fixtures/uncontrolled_refit_outputs.csv')
if list(inputs.columns) != metadata['features'] or len(inputs) != 16:
    raise ValueError('The QC panel must contain 16 vectors in locked feature order.')
if set(fault['id']) != set(levels['id']):
    raise ValueError('Uncontrolled-refit fixture does not cover exactly the 16 QC levels.')

model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
first = model.predict_proba(inputs)[:, 1]
second = model.predict_proba(inputs)[:, 1]
repeat_max = float(np.max(np.abs(first - second)))
expected = levels['expected_risk'].to_numpy(dtype=float)
fault_map = dict(zip(fault['id'], fault['observed_risk']))
tolerance = 1e-6
threshold = metadata['threshold']
incident_days = list(range(66, 73))
rows = []
for day in range(1, 91):
    for index, level in levels.iterrows():
        observed = float(fault_map[level['id']]) if day in incident_days else float(first[index])
        target = float(expected[index])
        deviation = abs(observed - target)
        rows.append({
            'day': day,
            'id': level['id'],
            'expected_risk': target,
            'observed_risk': observed,
            'absolute_deviation': deviation,
            'status': 'Out of control' if deviation > tolerance else 'In control',
            'incident': 'Uncontrolled refit' if day in incident_days else '',
        })
log = pd.DataFrame(rows)
log.to_csv(args.output_dir / 'qc_90day_reproduced.csv', index=False)

incident = log[log['day'].isin(incident_days)]
baseline = log[~log['day'].isin(incident_days)]
flips = []
for level_id, group in incident.groupby('id'):
    expected_call = bool(group['expected_risk'].iloc[0] >= threshold)
    observed_call = bool(group['observed_risk'].iloc[0] >= threshold)
    if expected_call != observed_call:
        flips.append(level_id)
detected_days = sorted(int(day) for day in log.loc[log['status'] == 'Out of control', 'day'].unique())
summary = {
    'status': 'PASS',
    'tolerance': tolerance,
    'model_sha256': hashlib.sha256((ROOT / 'model/frozen_lightgbm.joblib').read_bytes()).hexdigest(),
    'repeat_max_abs_deviation': repeat_max,
    'uncontrolled_refit': {
        'affected_levels': int((incident['absolute_deviation'] > tolerance).groupby(incident['id']).any().sum()),
        'affected_ids': sorted(incident.loc[incident['absolute_deviation'] > tolerance, 'id'].unique().tolist()),
        'max_abs_deviation': float(incident['absolute_deviation'].max()),
        'classification_flips': len(flips),
        'flip_ids': sorted(flips),
    },
    'days': 90,
    'baseline_days_in_control': int(baseline['day'].nunique()),
    'incident_days_detected': len(detected_days),
    'incident_days': detected_days,
}
# A clearer baseline assertion than relying on row counts alone.
if baseline.loc[baseline['status'] == 'Out of control', 'day'].nunique() != 0:
    summary['status'] = 'FAIL'
if len(log) != 1440 or detected_days != incident_days or len(flips) != 2:
    summary['status'] = 'FAIL'

# Compare against the archived expected aggregate simulation log.
archived = pd.read_csv(ROOT / 'simulation/results/qc_90day_expected.csv')
if len(archived) != len(log):
    raise RuntimeError('Archived simulation row count mismatch.')
comparison = {
    'rows': int(len(log)),
    'max_expected_risk_difference': float(np.max(np.abs(log['expected_risk'] - archived['expected_risk']))),
    'max_observed_risk_difference': float(np.max(np.abs(log['observed_risk'] - archived['observed_risk']))),
    'status_mismatches': int((log['status'].to_numpy() != archived['status'].to_numpy()).sum()),
    'incident_mismatches': int((log['incident'].fillna('').to_numpy() != archived['incident'].fillna('').to_numpy()).sum()),
}
if max(comparison[key] for key in ['max_expected_risk_difference', 'max_observed_risk_difference']) > 1e-14:
    summary['status'] = 'FAIL'
if comparison['status_mismatches'] or comparison['incident_mismatches']:
    summary['status'] = 'FAIL'
summary['archived_log_comparison'] = comparison
(args.output_dir / 'qc_90day_summary.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps(summary, indent=2))
if summary['status'] != 'PASS':
    raise SystemExit(1)
