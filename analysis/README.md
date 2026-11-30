# Restricted-data analysis workflows

The scripts in this directory are executable analysis workflows, not fabricated records of a new run. They require approved local admission-level data unless stated otherwise. Generated outputs default to `analysis/generated/`, which is git-ignored.

## Environment

```bash
python3 -m pip install -r analysis/requirements-core.txt
# For all seven algorithms and scenario analysis:
python3 -m pip install -r analysis/requirements-lock.txt
```

Tested Python version: 3.12. Core package pins are recorded in the requirements files. Use an isolated local environment when possible.

## 1. Nested model evaluation from archived selections

```bash
python3 analysis/run_nested_model_selection.py \
  --development /private/path/development.xlsx
```

For a LightGBM-only check without bootstrap resampling:

```bash
python3 analysis/run_nested_model_selection.py \
  --development /private/path/development.xlsx \
  --models LightGBM --bootstrap 0
```

This script reconstructs 5-fold outer and 3-fold inner cross-validation using the archived fold-specific hyperparameters. It does **not** claim to reproduce an undocumented original hyperparameter-search history. Inner AP is calculated as the mean of three validation-fold AP values, matching the archived tuning-score convention; pooled inner OOF AP is also recorded. LightGBM's outer OOF predictions are used to recompute the locked Youden threshold.

The restricted-data LightGBM test in this archive reproduced AP `0.5154188644615408`, ROC-AUC `0.7898671328671328`, Brier score `0.08824067603206803`, and threshold `0.0601955157147423` exactly.

## 2. Refit the frozen configuration

```bash
python3 analysis/fit_frozen_lightgbm.py \
  --development /private/path/development.xlsx
```

The locked repository model is never overwritten. In the tested environment, the refit produced identical development risk scores (maximum difference `0.0`); its joblib byte hash differed because serialization is not a canonical numerical representation.

## 3. Frozen cross-campus evaluation

```bash
python3 analysis/run_cross_campus_validation.py \
  --validation /private/path/validation.xlsx
```

No tuning, model selection, threshold search, recalibration, or scenario recommendation is performed. Add `--bootstrap 0` for a quick point-estimate check.

## 4. Development-only SHAP importance

```bash
python3 analysis/run_shap_analysis.py \
  --development /private/path/development.xlsx
```

Only aggregate importance is saved by default. `--save-record-contributions` explicitly creates private admission-level output in the git-ignored generated directory. The archived aggregate ranking was reproduced with a maximum absolute difference of `9.71e-17` in the tested environment.

## 5. Browser model export — public model only

```bash
python3 analysis/export_browser_model.py
```

This command needs no admission data and checks structural identity with `model/lightgbm_browser.json`.

## 6. Scenario analysis

See `scenario/README.md`. Scenario analyses use only the development cohort and are exploratory, not clinical operating-point recommendations.

## 中文

完整分析脚本需使用经批准的本地受限数据，生成目录默认不入库。嵌套分析按已归档的折内超参数重算，不把后补代码声称为原始调参历史的逐字记录。跨院区脚本只评价冻结模型和阈值；SHAP与场景分析只使用开发组。所有患者级预测和SHAP矩阵均不得公开上传。
