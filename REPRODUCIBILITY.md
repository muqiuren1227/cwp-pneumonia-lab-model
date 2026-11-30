# Reproducibility guide

## Layers of evidence

| Layer | Public archive alone | Restricted data required | Purpose |
|---|:---:|:---:|---|
| Browser build | Yes | No | Verify that the research-use prototype compiles |
| Public browser/Python numerical check | Yes | No | Verify risk-score and SHAP agreement on 20 fixed public vectors |
| Locked 16-level Python QC | Yes | No | Detect deviation from fixed numerical targets |
| Ninety-day simulation replay | Yes | No | Recompute 1,440 QC records and fault detection |
| Browser model export | Yes | No | Re-export 400 trees and compare structure |
| Nested model evaluation | No | Development | Recompute outer OOF metrics from archived fold selections |
| Frozen model refit | No | Development | Check the locked training configuration |
| Cross-campus evaluation | No | Validation | Evaluate the frozen model and threshold only |
| Global SHAP importance | No | Development | Recompute aggregate model attribution |
| Scenario analyses | No | Development | Repeat exploratory development-only analyses |
| Original full-cohort browser check | No | Both | Reproduce 1,446 risk comparisons and 20 SHAP cases |

## Public test sequence

Tested environment: Python 3.12, Node.js 20.20.2, npm 11.19.0, LightGBM 4.6.0, scikit-learn 1.7.2.

```bash
npm --prefix browser ci
npm --prefix browser run build
node verification/run_public_verification.mjs

python3 -m pip install -r analysis/requirements-core.txt
python3 qc/run_locked_qc.py
python3 simulation/run_90day_qc_simulation.py
python3 analysis/export_browser_model.py
```

Expected results are listed in `verification/expected_results.md` and `simulation/README.md`. Generated QC and simulation outputs are intentionally git-ignored; the public archive includes expected aggregate logs and summaries for comparison.

## Restricted-data sequence

Use the commands in `analysis/README.md`. Do not combine the development and validation files for training or selection. The locked random seed is `20261116`; scenario bootstrap seed is `20261117`. Candidate selection uses average precision. The primary LightGBM threshold is recomputed from development nested outer OOF risk scores with Youden J and the archived tie-breaking rule.

The complete seven-algorithm analysis was not rerun from raw data during public-package assembly. Restricted-data tests covered the LightGBM nested workflow (without bootstrap), frozen refit, cross-campus evaluation including 2,000 bootstrap resamples, SHAP aggregate importance, and browser model export. Cross-campus point estimates matched the archived values; newly seeded bootstrap intervals are an implementation check and are not asserted to reproduce every archived interval endpoint. Public build, numerical verification, locked QC, and 90-day simulation were run in full. Fresh `npm ci` repeatedly exceeded sandbox filesystem deadlines, so it is not claimed as a clean-install pass; the production build and ESLint passed with preinstalled package versions matching the lockfile, and the included GitHub workflow runs `npm ci` on a clean runner. See `verification/results/repository_test_summary.json` for the final machine-readable test record.

## Numerical interpretation

Exact bitwise joblib serialization is not expected across every environment. Numerical agreement, feature order, model structure, file hashes for the archived artifacts, and aggregate performance are the relevant checks. Small floating-point differences must remain within the tolerances stated in the verification scripts.

## Privacy gate before every commit

```bash
git status --ignored
```

Confirm that no Excel file, `.npy`, `.npz`, generated admission-level result, browser export, screenshot with patient information, local-storage dump, `.env`, credential, or token is staged. Public demonstrations should use only the fixed QC scenarios.

## 中文复现入口

公开部分依次执行网页构建、20向量数值验证、16水平QC和90天模拟即可。完整临床性能复现必须另有受限数据。打包过程中已实际测试LightGBM嵌套流程、冻结重拟合、含2,000次bootstrap的跨院区评价和SHAP汇总重要性，但未宣称重新运行了全部七算法或场景分析。跨院区点估计与归档值一致，新随机序列所得区间不宣称与归档区间端点逐位一致。沙箱内全新 `npm ci` 多次超时，因此不将其记为干净安装通过；生产构建和ESLint已用与锁文件一致的预装依赖版本通过，随附GitHub工作流可在干净运行器执行 `npm ci`。最终测试记录见 `verification/results/repository_test_summary.json`。
