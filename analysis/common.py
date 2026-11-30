"""Shared, dependency-light utilities for the restricted-data analysis workflows."""
from pathlib import Path
import json

import numpy as np
import pandas as pd
from scipy.optimize import brentq, minimize
from scipy.special import expit, logit
from sklearn.base import clone  # noqa: F401  (public convenience import)
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    matthews_corrcoef,
    roc_auc_score,
    roc_curve,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
SEED = 20261116


def load_table(path):
    path = Path(path)
    if path.suffix.lower() in {'.xlsx', '.xls'}:
        return pd.read_excel(path)
    if path.suffix.lower() == '.csv':
        return pd.read_csv(path)
    raise ValueError(f'Unsupported data format: {path.suffix}; use .xlsx, .xls, or .csv')


def load_development(path):
    metadata = json.loads((ROOT / 'model/frozen_analysis.json').read_text())
    frame = load_table(path)
    required = metadata['features'] + ['Diagnosis']
    missing = [column for column in required if column not in frame.columns]
    if missing:
        raise ValueError(f'Missing required columns: {missing}')
    y = frame['Diagnosis'].astype(int).to_numpy()
    if not set(np.unique(y)).issubset({0, 1}):
        raise ValueError('Diagnosis must be coded 0 (non-pneumonia) or 1 (pneumonia).')
    return frame[metadata['features']], y, metadata


def clean_params(params):
    return {key.replace('model__', ''): value for key, value in params.items()}


def fixed_settings():
    protocol = json.loads((ROOT / 'scenario/scenario_protocol.json').read_text())
    return protocol['fixed_estimator_settings']


def make_estimator(model_name, params):
    """Reconstruct one candidate using archived fold-specific hyperparameters."""
    params = clean_params(params)
    fixed = fixed_settings()[model_name].copy()
    if model_name == 'LightGBM':
        from lightgbm import LGBMClassifier
        return LGBMClassifier(**params, **fixed)
    if model_name == 'XGBoost':
        from xgboost import XGBClassifier
        return XGBClassifier(**params, **fixed)
    if model_name == 'CatBoost':
        from catboost import CatBoostClassifier
        if params.get('auto_class_weights') == 'None':
            params['auto_class_weights'] = None
        return CatBoostClassifier(**params, **fixed)
    if model_name in {'RandomForest', 'ExtraTrees'}:
        cls = RandomForestClassifier if model_name == 'RandomForest' else ExtraTreesClassifier
        return Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('model', cls(**params, **fixed)),
        ])
    if model_name in {'LASSO', 'Logistic'}:
        return Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('model', LogisticRegression(**params, **fixed)),
        ])
    raise ValueError(f'Unknown candidate algorithm: {model_name}')


def select_youden_threshold(y_true, risk):
    """Locked tie-breaking: Youden J, then min(Se, Sp), then higher threshold."""
    fpr, tpr, thresholds = roc_curve(y_true, risk, drop_intermediate=False)
    sensitivity = tpr
    specificity = 1 - fpr
    candidates = [
        ((float(sensitivity[i] + specificity[i] - 1),
          float(min(sensitivity[i], specificity[i])), float(threshold)), float(threshold))
        for i, threshold in enumerate(thresholds)
    ]
    return max(candidates, key=lambda item: item[0])[1]


def metric_dict(y_true, risk, threshold):
    y_true = np.asarray(y_true, dtype=int)
    risk = np.asarray(risk, dtype=float)
    decision = risk >= threshold
    tp = int(np.sum(decision & (y_true == 1)))
    fn = int(np.sum((~decision) & (y_true == 1)))
    tn = int(np.sum((~decision) & (y_true == 0)))
    fp = int(np.sum(decision & (y_true == 0)))
    sensitivity = tp / (tp + fn) if tp + fn else float('nan')
    specificity = tn / (tn + fp) if tn + fp else float('nan')
    ppv = tp / (tp + fp) if tp + fp else float('nan')
    npv = tn / (tn + fn) if tn + fn else float('nan')
    f1 = 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else float('nan')
    return {
        'n': int(len(y_true)),
        'events': int(y_true.sum()),
        'TP': tp, 'FN': fn, 'TN': tn, 'FP': fp,
        'sensitivity': float(sensitivity),
        'specificity': float(specificity),
        'PPV': float(ppv), 'NPV': float(npv),
        'F1': float(f1),
        'MCC': float(matthews_corrcoef(y_true, decision)),
        'balanced_accuracy': float((sensitivity + specificity) / 2),
        'Youden_J': float(sensitivity + specificity - 1),
        'predicted_positive_fraction': float(np.mean(decision)),
        'AP': float(average_precision_score(y_true, risk)),
        'ROC_AUC': float(roc_auc_score(y_true, risk)),
        'Brier': float(brier_score_loss(y_true, risk)),
    }


def calibration(y_true, risk):
    risk = np.clip(np.asarray(risk, dtype=float), 1e-12, 1 - 1e-12)
    linear_predictor = logit(risk)
    outcome = np.asarray(y_true, dtype=float)
    try:
        citl = brentq(lambda intercept: float(np.sum(outcome - expit(intercept + linear_predictor))), -50, 50)
    except ValueError:
        citl = float('nan')

    def objective(beta):
        eta = beta[0] + beta[1] * linear_predictor
        return float(np.sum(np.logaddexp(0, eta) - outcome * eta))

    fit = minimize(objective, np.array([citl, 1.0]), method='L-BFGS-B')
    return {
        'CITL': float(citl),
        'slope': float(fit.x[1]),
        'intercept_with_free_slope': float(fit.x[0]),
    }


def bootstrap_summary(y_true, risk, threshold, iterations=2000, seed=20261117, include_calibration=True):
    """Ordinary admission-level bootstrap of fixed predictions; no model refitting."""
    metric_names = [
        'AP', 'ROC_AUC', 'Brier', 'sensitivity', 'specificity',
        'PPV', 'NPV', 'F1', 'MCC',
    ]
    rng = np.random.default_rng(seed)
    samples = {name: [] for name in metric_names}
    calibration_samples = []
    y_true = np.asarray(y_true, dtype=int)
    risk = np.asarray(risk, dtype=float)
    for _ in range(iterations):
        indices = rng.integers(0, len(y_true), len(y_true))
        if len(np.unique(y_true[indices])) < 2:
            continue
        values = metric_dict(y_true[indices], risk[indices], threshold)
        for name in metric_names:
            samples[name].append(values[name])
        if include_calibration:
            calibration_samples.append(calibration(y_true[indices], risk[indices]))
    intervals = {}
    for name, values in samples.items():
        finite = np.asarray(values, dtype=float)
        finite = finite[np.isfinite(finite)]
        low, high = np.percentile(finite, [2.5, 97.5])
        intervals[name] = {'low': float(low), 'high': float(high)}
    output = {'iterations_requested': iterations, 'metric_95CI': intervals}
    if include_calibration:
        for name in ['CITL', 'slope']:
            values = np.asarray([item[name] for item in calibration_samples], dtype=float)
            values = values[np.isfinite(values)]
            low, high = np.percentile(values, [2.5, 97.5])
            output[f'{name}_95CI'] = {'low': float(low), 'high': float(high)}
    return output


def write_json(path, payload):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=True) + '\n')
