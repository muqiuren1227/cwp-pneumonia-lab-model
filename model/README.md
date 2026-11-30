# Frozen model artifacts

## Locked objects

| File | Purpose |
|---|---|
| `frozen_lightgbm.joblib` | Python/scikit-learn LightGBM model, 400 trees |
| `lightgbm_browser.json` | Dependency-free tree export used by the browser and Node.js checks |
| `frozen_analysis.json` | Feature order, hyperparameters, threshold, seed, and cohort lock |
| `feature_schema.csv` | Ordered feature dictionary, units, groups, and aggregate development summaries |
| `performance_summary.json` | Aggregate development and cross-campus results; no admission-level records |
| `nested_fold_configs/` | Fold-specific selected hyperparameters for all seven candidates |
| `SHA256SUMS.txt` | Integrity hashes for core model and QC artifacts |

Locked LightGBM settings: `num_leaves=31`, `learning_rate=0.05`, `min_child_samples=10`, `max_depth=-1`, `subsample=1`, `colsample_bytree=1`, `reg_lambda=1`, `class_weight='balanced'`, and 400 trees. The random seed is `20261116`. Missing values follow native LightGBM branches without outcome-dependent truncation or Winsorization.

The classification threshold is `0.0601955157147423` (often displayed as `0.0601955157` or `0.0602`). Model outputs are termed **predicted risk** or **risk score**. They should not be interpreted directly as calibrated absolute risks; local recalibration is required before application in a new setting.

The frozen Python model SHA-256 is:

`29d132b4d68ae3d9048011f4583cfc874e6654250a53714dea1bd20baaa2c5da`

A newly serialized joblib file can have a different byte hash across environments even when predictions are identical. Use `analysis/fit_frozen_lightgbm.py` to compare numerical outputs as well as hashes. Load joblib files only from a trusted source.

## Performance reference

Development nested out-of-fold results: AP `0.5154188645`, ROC-AUC `0.7898671329`, and Brier score `0.0882406760`. Cross-campus results: ROC-AUC `0.7315620399`, AP `0.5448722148`, Brier score `0.1503177058`; at the locked threshold, sensitivity `0.6774193548`, specificity `0.6846473029`, PPV `0.3559322034`, and NPV `0.8918918919` (TP=42, FN=20, TN=165, FP=76).

These are retrospective study results. Cross-campus validation is not described as independent multicenter external validation.

## 中文

本目录保存冻结LightGBM模型、浏览器树结构、特征顺序、阈值、折内配置和汇总性能。模型输出统一称为predicted risk或risk score。SHA-256用于文件完整性核对，不是密码，也不包含患者信息。完整性能数据为汇总结果，不包含逐条住院记录。
