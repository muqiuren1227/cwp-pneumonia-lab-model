#!/usr/bin/env python3
"""Evaluate the frozen model and threshold once on the cross-campus cohort.

No tuning, model selection, threshold search, recalibration, or scenario analysis
is performed in this script. Admission-level predictions are git-ignored.
"""
from pathlib import Path
import argparse
import json

import joblib
import numpy as np

from common import (
    ROOT, bootstrap_summary, calibration, load_table, metric_dict, write_json,
)

parser = argparse.ArgumentParser()
parser.add_argument('--validation', type=Path, required=True, help='Restricted cross-campus .xlsx or .csv')
parser.add_argument('--output-dir', type=Path, default=ROOT / 'analysis/generated/validation')
parser.add_argument('--bootstrap', type=int, default=2000, help='Use 0 for a quick point-estimate run')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

metadata = json.loads((ROOT / 'model/frozen_analysis.json').read_text())
features = metadata['features']
frame = load_table(args.validation)
missing = [column for column in features + ['Diagnosis'] if column not in frame.columns]
if missing:
    raise ValueError(f'Missing required columns: {missing}')
y = frame['Diagnosis'].astype(int).to_numpy()
if len(y) != 303 or int(y.sum()) != 62:
    raise ValueError('Expected the locked cross-campus cohort: 303 admissions and 62 pneumonia events.')
model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
risk = model.predict_proba(frame[features])[:, 1]
threshold = metadata['threshold']
result = {
    'design': 'Frozen model and threshold; no validation-derived fitting or selection.',
    'threshold': threshold,
    'metrics': metric_dict(y, risk, threshold),
    'calibration': calibration(y, risk),
}
if args.bootstrap:
    result['bootstrap'] = bootstrap_summary(y, risk, threshold, iterations=args.bootstrap)
np.save(args.output_dir / 'validation_predictions.npy', risk)
write_json(args.output_dir / 'cross_campus_validation.json', result)

reported = json.loads((ROOT / 'model/performance_summary.json').read_text())['validation']
comparison = {
    name: {
        'recomputed': result['metrics'][name],
        'archived': reported[name]['value'],
        'absolute_difference': abs(result['metrics'][name] - reported[name]['value']),
    }
    for name in ['AP', 'ROC_AUC', 'Brier', 'sensitivity', 'specificity', 'PPV', 'NPV', 'F1', 'MCC']
}
write_json(args.output_dir / 'reported_value_comparison.json', comparison)
print(json.dumps(result['metrics'], indent=2))
print(f'Validation outputs written to {args.output_dir}')
