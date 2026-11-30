import json
import hashlib
from pathlib import Path
from collections import Counter

import numpy as np
import pandas as pd
from scipy.special import expit, logit
from scipy.optimize import brentq, minimize
from sklearn.base import clone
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
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from lightgbm import LGBMClassifier
from xgboost import XGBClassifier
from catboost import CatBoostClassifier

ROOT = Path(__file__).resolve().parents[1]
import argparse
_parser = argparse.ArgumentParser(description='Development-only scenario analysis; never use the cross-campus cohort here.')
_parser.add_argument('--development', type=Path, required=True)
_parser.add_argument('--output-dir', type=Path, default=ROOT / 'scenario/generated')
_args = _parser.parse_args()
OUT = _args.output_dir
OUT.mkdir(parents=True, exist_ok=True)
PROTOCOL_PATH = ROOT / 'scenario/scenario_protocol.json'
P = json.loads(PROTOCOL_PATH.read_text())
SEED = P['random_seed']
MODELS = P['candidate_algorithms']
SCENARIOS = ['balanced', 'high_sensitivity', 'high_specificity']

Xdf = pd.read_excel(_args.development)
y = Xdf[P['data']['outcome']].astype(int).to_numpy()
Xdf = Xdf[P['data']['features']]
X = Xdf.to_numpy(dtype=float)


def clean_params(params):
    return {k.replace('model__', ''): v for k, v in params.items()}


def make_estimator(model_name, fold):
    saved = json.loads((ROOT / 'model/nested_fold_configs' / f'{model_name}_nested.json').read_text())
    params = clean_params(saved['details'][fold - 1]['best_params'])
    fixed = P['fixed_estimator_settings'][model_name].copy()
    if model_name == 'LightGBM':
        return LGBMClassifier(**params, **fixed)
    if model_name == 'XGBoost':
        return XGBClassifier(**params, **fixed)
    if model_name == 'CatBoost':
        if params.get('auto_class_weights') == 'None':
            params['auto_class_weights'] = None
        return CatBoostClassifier(**params, **fixed)
    if model_name == 'RandomForest':
        model = RandomForestClassifier(**params, **fixed)
        return Pipeline([('imputer', SimpleImputer(strategy='median')), ('model', model)])
    if model_name == 'ExtraTrees':
        model = ExtraTreesClassifier(**params, **fixed)
        return Pipeline([('imputer', SimpleImputer(strategy='median')), ('model', model)])
    if model_name == 'LASSO':
        model = LogisticRegression(**params, **fixed)
        return Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('model', model),
        ])
    if model_name == 'Logistic':
        model = LogisticRegression(**params, **fixed)
        return Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('model', model),
        ])
    raise ValueError(model_name)


def fit_predict(model_name, fold, x_train, y_train, x_test):
    estimator = make_estimator(model_name, fold)
    estimator.fit(x_train, y_train)
    return estimator.predict_proba(x_test)[:, 1]


def choose_operating_point(y_true, risk, scenario, model_order):
    fpr, tpr, thresholds = roc_curve(y_true, risk, drop_intermediate=False)
    sensitivity = tpr
    specificity = 1 - fpr
    ap = average_precision_score(y_true, risk)
    candidates = []
    for i, threshold in enumerate(thresholds):
        sens = float(sensitivity[i])
        spec = float(specificity[i])
        threshold = float(threshold)
        if scenario == 'balanced':
            key = (sens + spec - 1, min(sens, spec), threshold)
        elif scenario == 'high_sensitivity':
            if sens < 0.90 - 1e-12:
                continue
            key = (spec, sens, threshold)
        elif scenario == 'high_specificity':
            if spec < 0.90 - 1e-12:
                continue
            key = (sens, spec, -threshold)
        else:
            raise ValueError(scenario)
        candidates.append((key, threshold, sens, spec))
    if not candidates:
        raise RuntimeError(f'No feasible threshold for {scenario}')
    _, threshold, sens, spec = max(candidates, key=lambda z: z[0])
    if scenario == 'balanced':
        algorithm_key = (sens + spec - 1, min(sens, spec), ap, -model_order)
    elif scenario == 'high_sensitivity':
        algorithm_key = (spec, sens, ap, -model_order)
    else:
        algorithm_key = (sens, spec, ap, -model_order)
    return {
        'threshold': threshold,
        'inner_sensitivity': sens,
        'inner_specificity': spec,
        'inner_youden_j': sens + spec - 1,
        'inner_AP': float(ap),
        'algorithm_key': algorithm_key,
    }


def calibration(y_true, risk):
    p = np.clip(np.asarray(risk, dtype=float), 1e-12, 1 - 1e-12)
    lp = logit(p)
    yy = np.asarray(y_true, dtype=float)
    try:
        citl = brentq(lambda a: float(np.sum(yy - expit(a + lp))), -50, 50)
    except ValueError:
        citl = float('nan')

    def objective(beta):
        eta = beta[0] + beta[1] * lp
        return float(np.sum(np.logaddexp(0, eta) - yy * eta))

    fit = minimize(objective, np.array([citl, 1.0]), method='L-BFGS-B')
    return {
        'CITL': float(citl),
        'slope': float(fit.x[1]),
        'intercept_with_free_slope': float(fit.x[0]),
    }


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


outer = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
outer_splits = list(outer.split(X, y))
oof = {s: np.full(len(y), np.nan) for s in SCENARIOS}
oof_threshold = {s: np.full(len(y), np.nan) for s in SCENARIOS}
selection_rows = []
candidate_rows = []
fold_metric_rows = []

for fold, (train_index, test_index) in enumerate(outer_splits, start=1):
    print(f'Outer fold {fold}/5: train={len(train_index)}, test={len(test_index)}', flush=True)
    x_train, x_test = X[train_index], X[test_index]
    y_train, y_test = y[train_index], y[test_index]
    inner = StratifiedKFold(n_splits=3, shuffle=True, random_state=SEED + fold)
    inner_splits = list(inner.split(x_train, y_train))
    inner_oof = {}
    for model_order, model_name in enumerate(MODELS):
        pred = np.full(len(train_index), np.nan)
        for inner_train, inner_valid in inner_splits:
            pred[inner_valid] = fit_predict(
                model_name, fold,
                x_train[inner_train], y_train[inner_train],
                x_train[inner_valid],
            )
        assert np.isfinite(pred).all()
        inner_oof[model_name] = pred
        for scenario in SCENARIOS:
            op = choose_operating_point(y_train, pred, scenario, model_order)
            row = {
                'outer_fold': fold,
                'scenario': scenario,
                'model': model_name,
                **{k: v for k, v in op.items() if k != 'algorithm_key'},
            }
            candidate_rows.append(row)
    np.savez_compressed(OUT / f'scenario_inner_oof_fold{fold}.npz', **inner_oof)

    fold_selection = {}
    for scenario in SCENARIOS:
        candidates = [r for r in candidate_rows if r['outer_fold'] == fold and r['scenario'] == scenario]
        # Reconstruct the locked algorithm-selection key without storing tuples in CSV.
        scored = []
        for row in candidates:
            model_order = MODELS.index(row['model'])
            sens = row['inner_sensitivity']
            spec = row['inner_specificity']
            ap = row['inner_AP']
            if scenario == 'balanced':
                key = (row['inner_youden_j'], min(sens, spec), ap, -model_order)
            elif scenario == 'high_sensitivity':
                key = (spec, sens, ap, -model_order)
            else:
                key = (sens, spec, ap, -model_order)
            scored.append((key, row))
        selected = max(scored, key=lambda z: z[0])[1]
        fold_selection[scenario] = selected
        selection_rows.append(selected.copy())
        print(
            f"  {scenario}: {selected['model']}, "
            f"threshold={selected['threshold']:.6g}, "
            f"inner Se={selected['inner_sensitivity']:.3f}, "
            f"inner Sp={selected['inner_specificity']:.3f}",
            flush=True,
        )

    fitted_predictions = {}
    for model_name in sorted({v['model'] for v in fold_selection.values()}):
        fitted_predictions[model_name] = fit_predict(
            model_name, fold, x_train, y_train, x_test
        )
    for scenario in SCENARIOS:
        selected = fold_selection[scenario]
        pred = fitted_predictions[selected['model']]
        threshold = selected['threshold']
        oof[scenario][test_index] = pred
        oof_threshold[scenario][test_index] = threshold
        fold_metrics = metric_dict(y_test, pred, threshold)
        fold_metric_rows.append({
            'outer_fold': fold,
            'scenario': scenario,
            'selected_model': selected['model'],
            'threshold': threshold,
            **fold_metrics,
        })
        print(
            f"    outer Se={fold_metrics['sensitivity']:.3f}, "
            f"Sp={fold_metrics['specificity']:.3f}",
            flush=True,
        )

for scenario in SCENARIOS:
    assert np.isfinite(oof[scenario]).all()
    assert np.isfinite(oof_threshold[scenario]).all()
    np.save(OUT / f'scenario_{scenario}_oof.npy', oof[scenario])
    np.save(OUT / f'scenario_{scenario}_threshold.npy', oof_threshold[scenario])

pd.DataFrame(selection_rows).to_csv(OUT / 'scenario_selections.csv', index=False)
pd.DataFrame(candidate_rows).to_csv(OUT / 'scenario_candidate_operating_points.csv', index=False)
pd.DataFrame(fold_metric_rows).to_csv(OUT / 'scenario_fold_metrics.csv', index=False)

results = {
    'protocol_file': 'scenario/scenario_protocol.json',
    'protocol_sha256': hashlib.sha256(PROTOCOL_PATH.read_bytes()).hexdigest(),
    'scenarios': {},
}
rng = np.random.default_rng(P['bootstrap_seed'])
metric_names = [
    'sensitivity', 'specificity', 'PPV', 'NPV', 'F1', 'MCC',
    'balanced_accuracy', 'Youden_J', 'predicted_positive_fraction',
    'AP', 'ROC_AUC', 'Brier',
]
for scenario in SCENARIOS:
    overall = metric_dict(y, oof[scenario], oof_threshold[scenario])
    boot = {m: [] for m in metric_names}
    for _ in range(2000):
        idx = rng.integers(0, len(y), len(y))
        if len(np.unique(y[idx])) < 2:
            continue
        values = metric_dict(y[idx], oof[scenario][idx], oof_threshold[scenario][idx])
        for name in metric_names:
            boot[name].append(values[name])
    intervals = {}
    for name in metric_names:
        values = np.asarray(boot[name], dtype=float)
        values = values[np.isfinite(values)]
        low, high = np.percentile(values, [2.5, 97.5])
        intervals[name] = {'low': float(low), 'high': float(high)}
    selected_models = [r['model'] for r in selection_rows if r['scenario'] == scenario]
    thresholds = [r['threshold'] for r in selection_rows if r['scenario'] == scenario]
    fold_rows = [r for r in fold_metric_rows if r['scenario'] == scenario]
    results['scenarios'][scenario] = {
        'overall': overall,
        'bootstrap_95CI': intervals,
        'calibration_descriptive': calibration(y, oof[scenario]),
        'selection_counts': dict(Counter(selected_models)),
        'selected_models_by_fold': selected_models,
        'thresholds_by_fold': thresholds,
        'threshold_median': float(np.median(thresholds)),
        'threshold_min': float(np.min(thresholds)),
        'threshold_max': float(np.max(thresholds)),
        'outer_fold_sensitivity_range': [float(min(r['sensitivity'] for r in fold_rows)), float(max(r['sensitivity'] for r in fold_rows))],
        'outer_fold_specificity_range': [float(min(r['specificity'] for r in fold_rows)), float(max(r['specificity'] for r in fold_rows))],
    }

(OUT / 'scenario_results.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
print('\nFinal nested outer-OOF summary:', flush=True)
for scenario in SCENARIOS:
    r = results['scenarios'][scenario]
    print(scenario, r['selection_counts'], flush=True)
    print({k: r['overall'][k] for k in ['sensitivity', 'specificity', 'PPV', 'NPV', 'AP', 'ROC_AUC', 'Brier']}, flush=True)
print('Saved:', OUT / 'scenario_results.json', flush=True)
