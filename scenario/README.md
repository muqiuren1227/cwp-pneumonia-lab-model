# Development-only exploratory scenario analysis

`run_scenario_nested.py` implements balanced, high-sensitivity, and high-specificity analyses using only the development cohort. It reads the archived outer-fold algorithm configurations and generates inner OOF predictions for algorithm/threshold selection, followed by outer-fold evaluation. The cross-campus cohort is prohibited from all selection and tuning steps.

```bash
python3 -m pip install -r analysis/requirements-lock.txt
python3 scenario/run_scenario_nested.py \
  --development /private/path/development.xlsx
```

Outputs default to `scenario/generated/` and include admission-level arrays, which are git-ignored. Public files in this directory contain only aggregate results, fold selections, thresholds, fold metrics, and candidate operating points.

The archived balanced scenario gave sensitivity `0.629` and specificity `0.830`; the high-sensitivity scenario gave sensitivity `0.902` and specificity `0.385`; the high-specificity scenario gave sensitivity `0.594` and specificity `0.896`. Algorithm selection was unstable across folds. These exploratory development-only analyses do not constitute clinical scenario recommendations and were not used to alter the frozen LightGBM model or its locked threshold.

`scenario_protocol.json` is an analysis-specific locked protocol, not a substitute for the original approved study protocol.

## 中文

场景分析仅使用开发组，属于探索性方法学分析。公开文件为汇总结果，不含逐条预测或内层OOF数组。跨院区验证组不得用于场景选择、调参或阈值确定；场景结果不构成临床推荐，也不改变冻结主模型。
