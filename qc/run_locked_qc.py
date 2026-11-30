#!/usr/bin/env python3
"""Run the 16-level fixed-input algorithm QC panel against the frozen model."""
from pathlib import Path
import argparse
import hashlib
import json

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=ROOT / 'qc/results/qc_panel_reproduced.csv')
args = parser.parse_args()
args.output.parent.mkdir(parents=True, exist_ok=True)

metadata = json.loads((ROOT / 'model/frozen_analysis.json').read_text())
levels = pd.read_csv(ROOT / 'qc/qc_levels.csv')
inputs = pd.read_csv(ROOT / 'qc/qc_panel_inputs.csv')
if list(inputs.columns) != metadata['features'] or len(inputs) != len(levels):
    raise ValueError('QC input order or row count does not match the locked feature schema.')
model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
observed = model.predict_proba(inputs)[:, 1]
expected = levels['expected_risk'].to_numpy(dtype=float)
deviation = np.abs(observed - expected)
tolerance = 1e-6
threshold = metadata['threshold']
result = pd.DataFrame({
    'id': levels['id'],
    'scenario': levels['scenario'],
    'expected_risk': expected,
    'observed_risk': observed,
    'absolute_deviation': deviation,
    'call': np.where(observed >= threshold, 'Positive', 'Negative'),
    'status': np.where(deviation <= tolerance, 'PASS', 'OUT OF CONTROL'),
})
result.to_csv(args.output, index=False)
summary = {
    'status': 'PASS' if bool(np.all(deviation <= tolerance)) else 'FAIL',
    'levels': int(len(levels)),
    'tolerance': tolerance,
    'threshold': threshold,
    'max_absolute_deviation': float(deviation.max()),
    'model_sha256': hashlib.sha256((ROOT / 'model/frozen_lightgbm.joblib').read_bytes()).hexdigest(),
}
summary_path = args.output.with_name('qc_panel_summary.json')
summary_path.write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps(summary, indent=2))
if summary['status'] != 'PASS':
    raise SystemExit(1)
