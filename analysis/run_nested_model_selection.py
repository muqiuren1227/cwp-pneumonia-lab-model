#!/usr/bin/env python3
"""Recompute nested-CV evaluation from archived fold-specific model selections.

This script does not invent or repeat an undocumented hyperparameter search. It
uses the locked configuration for each outer fold, reconstructs the three-fold
inner predictions as a selection audit, refits on the outer training data, and
writes held-out predictions. Admission-level outputs go to a git-ignored folder.
"""
from pathlib import Path
import argparse
import json
import shutil

import numpy as np
from sklearn.metrics import average_precision_score
from sklearn.model_selection import StratifiedKFold

from common import (
    ROOT, SEED, bootstrap_summary, calibration, load_development,
    make_estimator, metric_dict, select_youden_threshold, write_json,
)

parser = argparse.ArgumentParser()
parser.add_argument('--development', type=Path, required=True, help='Restricted development .xlsx or .csv')
parser.add_argument('--output-dir', type=Path, default=ROOT / 'analysis/generated/nested')
parser.add_argument('--models', nargs='+', default=['LightGBM', 'RandomForest', 'XGBoost', 'ExtraTrees', 'CatBoost', 'LASSO', 'Logistic'])
parser.add_argument('--bootstrap', type=int, default=2000, help='LightGBM bootstrap iterations; use 0 for a quick run')
args = parser.parse_args()
args.output_dir.mkdir(parents=True, exist_ok=True)

X, y, metadata = load_development(args.development)
if len(y) != metadata['development_n'] or int(y.sum()) != metadata['development_events']:
    raise ValueError('Development cohort size/event count differs from frozen_analysis.json.')
X = X.to_numpy(dtype=float)
outer = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
outer_splits = list(outer.split(X, y))
summary = []
lightgbm_oof = None

for model_name in args.models:
    source = ROOT / 'model/nested_fold_configs' / f'{model_name}_nested.json'
    archived = json.loads(source.read_text())
    oof = np.full(len(y), np.nan)
    details = []
    for fold, (train_index, test_index) in enumerate(outer_splits, start=1):
        fold_record = archived['details'][fold - 1]
        if fold_record['fold'] != fold:
            raise ValueError(f'Fold ordering mismatch in {source}')
        params = fold_record['best_params']
        x_train, x_test = X[train_index], X[test_index]
        y_train = y[train_index]
        inner = StratifiedKFold(n_splits=3, shuffle=True, random_state=SEED + fold)
        inner_oof = np.full(len(train_index), np.nan)
        inner_fold_ap = []
        for inner_train, inner_valid in inner.split(x_train, y_train):
            estimator = make_estimator(model_name, params)
            estimator.fit(x_train[inner_train], y_train[inner_train])
            inner_oof[inner_valid] = estimator.predict_proba(x_train[inner_valid])[:, 1]
            inner_fold_ap.append(average_precision_score(y_train[inner_valid], inner_oof[inner_valid]))
        # The archived tuning score is the mean of the three inner validation-fold
        # AP values (the search-cv convention), not AP of pooled inner OOF scores.
        inner_ap = float(np.mean(inner_fold_ap))
        pooled_inner_ap = float(average_precision_score(y_train, inner_oof))
        estimator = make_estimator(model_name, params)
        estimator.fit(x_train, y_train)
        oof[test_index] = estimator.predict_proba(x_test)[:, 1]
        details.append({
            'fold': fold,
            'inner_AP': inner_ap,
            'pooled_inner_OOF_AP': pooled_inner_ap,
            'archived_inner_AP': fold_record['inner_AP'],
            'inner_AP_absolute_difference': abs(inner_ap - fold_record['inner_AP']),
            'best_params': params,
        })
        print(f'{model_name} fold {fold}/5: inner AP={inner_ap:.10f}', flush=True)
    if not np.isfinite(oof).all():
        raise RuntimeError(f'Incomplete outer OOF predictions for {model_name}')
    np.save(args.output_dir / f'{model_name}_nested_oof.npy', oof)
    metrics = {
        'AP': float(average_precision_score(y, oof)),
        'ROC_AUC': float(metric_dict(y, oof, 0.5)['ROC_AUC']),
        'Brier': float(metric_dict(y, oof, 0.5)['Brier']),
    }
    summary.append({
        'model': model_name,
        **metrics,
        'archived_AP': archived['AP'],
        'AP_absolute_difference': abs(metrics['AP'] - archived['AP']),
        'archived_ROC_AUC': archived['ROC_AUC'],
        'archived_Brier': archived['Brier'],
    })
    write_json(args.output_dir / f'{model_name}_fold_audit.json', {'model': model_name, 'details': details})
    if model_name == 'LightGBM':
        lightgbm_oof = oof.copy()

write_json(args.output_dir / 'candidate_nested_performance.json', summary)
if lightgbm_oof is not None:
    threshold = select_youden_threshold(y, lightgbm_oof)
    point = metric_dict(y, lightgbm_oof, threshold)
    result = {
        'model': 'LightGBM',
        'threshold': threshold,
        'archived_threshold': metadata['threshold'],
        'threshold_absolute_difference': abs(threshold - metadata['threshold']),
        'metrics': point,
        'calibration': calibration(y, lightgbm_oof),
    }
    if args.bootstrap:
        result['bootstrap'] = bootstrap_summary(y, lightgbm_oof, threshold, iterations=args.bootstrap)
    write_json(args.output_dir / 'lightgbm_nested_summary.json', result)
    print(f"Locked-threshold check: recomputed={threshold:.16g}; archived={metadata['threshold']:.16g}")
print(f'Nested evaluation written to {args.output_dir}')
