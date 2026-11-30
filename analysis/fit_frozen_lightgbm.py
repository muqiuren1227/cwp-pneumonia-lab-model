#!/usr/bin/env python3
"""Refit the locked LightGBM configuration on the restricted development cohort.

The locked repository artifact is never overwritten. The newly fitted model and
its aggregate comparison are written to analysis/generated/frozen by default.
"""
from pathlib import Path
import argparse
import hashlib
import json

import joblib
import numpy as np
from lightgbm import LGBMClassifier

from common import ROOT, load_development, write_json

parser = argparse.ArgumentParser()
parser.add_argument('--development', type=Path, required=True)
parser.add_argument('--output-dir', type=Path, default=ROOT / 'analysis/generated/frozen')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

X, y, metadata = load_development(args.development)
params = metadata['best_params']
model = LGBMClassifier(**params, random_state=metadata['random_seed'], n_jobs=1, verbosity=-1)
model.fit(X, y)
model_path = args.output_dir / 'frozen_lightgbm.joblib'
joblib.dump(model, model_path)
shutil_metadata = dict(metadata)
write_json(args.output_dir / 'frozen_analysis.json', shutil_metadata)

locked_path = ROOT / 'model/frozen_lightgbm.joblib'
locked = joblib.load(locked_path)
new_risk = model.predict_proba(X)[:, 1]
locked_risk = locked.predict_proba(X)[:, 1]
new_hash = hashlib.sha256(model_path.read_bytes()).hexdigest()
locked_hash = hashlib.sha256(locked_path.read_bytes()).hexdigest()
comparison = {
    'n_estimators': int(len(model.booster_.dump_model()['tree_info'])),
    'n_features': int(len(metadata['features'])),
    'new_model_sha256': new_hash,
    'locked_model_sha256': locked_hash,
    'sha256_match': new_hash == locked_hash,
    'development_max_absolute_risk_difference': float(np.max(np.abs(new_risk - locked_risk))),
    'note': 'A different joblib byte hash can occur across serialization environments; numerical predictions are the primary cross-environment check.',
}
write_json(args.output_dir / 'frozen_fit_check.json', comparison)
print(json.dumps(comparison, indent=2))
print(f'New model written to {model_path}; locked repository model was not modified.')
