# Data boundary and input contract

## What is public

The archive contains no original admission database and no patient identifiers.
Public numerical materials are limited to:

- the frozen model and its 63-feature schema;
- aggregate feature summaries and 30-bin cohort histogram counts;
- 16 fixed QC vectors (seven approved de-identified real-case vectors and nine synthetic probes);
- four additional synthetic public verification probes;
- fixed QC targets, simulated uncontrolled-refit outputs, and aggregate study results.

These materials support software verification, not re-estimation of the clinical cohort analyses.

## Required restricted inputs

The full workflows require two local files with identical column names and meanings:

| File | Cohort | Expected rows | Pneumonia events |
|---|---|---:|---:|
| `development.xlsx` | wards 3 and 17 | 1,143 | 143 |
| `validation.xlsx` | ward 4 | 303 | 62 |

Each file must contain:

- all 63 continuous laboratory columns in `model/feature_schema.csv` (file column order may differ; scripts select by name);
- `Diagnosis`, coded `1` for pneumonia and `0` for non-pneumonia;
- missing laboratory values as blank/NA, not zero;
- no direct patient identifiers in any analysis copy.

The development and validation files must remain separate. Ward 4 is reserved for final frozen-model evaluation and must not be used for tuning, model selection, recalibration, threshold selection, or scenario analysis.

## 中文说明

公开包不含原始住院数据库或患者身份信息。完整临床分析需要经批准的本地开发组和跨院区验证组数据；公开固定QC输入仅用于软件与数值复核，不能用于重新估计临床性能。所有患者级输入、预测和SHAP矩阵均应保存在被 `.gitignore` 排除的本地目录中。
