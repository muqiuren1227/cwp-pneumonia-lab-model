#!/usr/bin/env python3
"""Prepare local restricted-data references for full-cohort browser verification.

The output contains admission-level inputs, outcomes are not exported, and the
output directory is git-ignored. Do not commit or upload the generated files.
"""
from pathlib import Path
import argparse
import json

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--development', type=Path, required=True)
parser.add_argument('--validation', type=Path, required=True)
parser.add_argument('--output-dir', type=Path, default=ROOT / 'verification/restricted/generated')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

metadata = json.loads((ROOT / 'model/frozen_analysis.json').read_text())
features = metadata['features']
development = pd.read_excel(args.development)
validation = pd.read_excel(args.validation)
for name, frame in [('development', development), ('validation', validation)]:
    missing = [column for column in features if column not in frame.columns]
    if missing:
        raise ValueError(f'{name} is missing required columns: {missing}')

matrix = pd.concat([development[features], validation[features]], ignore_index=True)
model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
risk = model.predict_proba(matrix)[:, 1]
contributions = model.booster_.predict(matrix, pred_contrib=True)
np.save(args.output_dir / 'python_risk_scores.npy', risk)
np.save(args.output_dir / 'python_contributions.npy', contributions)
matrix.where(pd.notna(matrix), None).to_json(
    args.output_dir / 'all_inputs.json', orient='split', index=False,
)
print(f'Prepared restricted references for {len(matrix)} admissions in {args.output_dir}')
print('Keep this generated directory private; it is excluded from version control.')
