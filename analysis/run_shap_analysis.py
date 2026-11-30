#!/usr/bin/env python3
"""Compute global development-cohort SHAP importance from the frozen LightGBM booster.

LightGBM's pred_contrib=True returns exact tree-path-dependent contributions on
the raw log-odds scale, plus the base value in the final column. Only aggregate
importance is written unless --save-record-contributions is explicitly selected.
"""
from pathlib import Path
import argparse

import joblib
import numpy as np
import pandas as pd

from common import ROOT, load_development, write_json

parser = argparse.ArgumentParser()
parser.add_argument('--development', type=Path, required=True)
parser.add_argument('--output-dir', type=Path, default=ROOT / 'analysis/generated/shap')
parser.add_argument('--save-record-contributions', action='store_true', help='Private admission-level output; keep git-ignored')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

X, _, metadata = load_development(args.development)
model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
contributions = model.booster_.predict(X, pred_contrib=True)
if contributions.shape != (len(X), len(metadata['features']) + 1):
    raise RuntimeError(f'Unexpected contribution shape: {contributions.shape}')
importance = np.abs(contributions[:, :-1]).mean(axis=0)
table = pd.DataFrame({'feature': metadata['features'], 'mean_abs_shap': importance})
table = table.sort_values('mean_abs_shap', ascending=False).reset_index(drop=True)
table.to_csv(args.output_dir / 'shap_importance.csv', index=False)
if args.save_record_contributions:
    np.save(args.output_dir / 'development_shap_contributions_private.npy', contributions)

archived = pd.read_csv(ROOT / 'analysis/shap_importance.csv')
merged = table.merge(archived, on='feature', suffixes=('_recomputed', '_archived'))
max_difference = float(np.max(np.abs(merged['mean_abs_shap_recomputed'] - merged['mean_abs_shap_archived'])))
summary = {
    'cohort': 'development only',
    'n_admissions': int(len(X)),
    'scale': 'raw log-odds',
    'top20': table.head(20).to_dict(orient='records'),
    'max_absolute_difference_from_archived_importance': max_difference,
    'interpretation': 'Model attribution, not univariable discrimination, causal effect, or biological importance.',
}
write_json(args.output_dir / 'shap_summary.json', summary)
print(table.head(20).to_string(index=False))
print(f'Maximum difference from archived aggregate importance: {max_difference:.3g}')
