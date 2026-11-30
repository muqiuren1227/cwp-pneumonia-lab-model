# Archive test summary / 测试摘要

Test date: 2026-11-30. Machine-readable record: `verification/results/repository_test_summary.json`.

## Passed public checks

- TypeScript and Vite production browser build.
- ESLint source checks.
- Public 20-vector numerical verification: maximum predicted-risk difference `2.7755575615628914e-17`; maximum SHAP reference difference `8.881784197001252e-16`; maximum SHAP additivity error `2.7533531010703882e-14`.
- Sixteen-level Python QC: PASS at tolerance `1e-6`; maximum difference `1.1102230246251565e-16`.
- Ninety-day simulation: 1,440 rows, 83 unaffected days, seven detected incident days (66–72), maximum deviation `0.9437863474` at displayed precision, and classification flips in QC04/QC06.
- Browser model export: 400 trees and 63 features, structural identity PASS.
- Python syntax compilation for analysis, QC, simulation, scenario, and verification scripts.

## Passed restricted-data checks

- LightGBM nested evaluation: outer AP, ROC-AUC, Brier score, all five archived inner AP values, and the locked threshold reproduced exactly. This targeted run used `--bootstrap 0`.
- Frozen refit: development maximum absolute predicted-risk difference `0.0`. The newly serialized joblib hash differed, as documented.
- Cross-campus evaluation: 2,000 bootstrap resamples completed; all point estimates matched the archived results. Newly seeded interval endpoints are not claimed to match every archived endpoint.
- Development SHAP aggregate importance: maximum absolute difference `9.71e-17` from the archived values.

## Not claimed

- A full seven-algorithm nested rerun was not performed during assembly.
- A new full scenario-analysis rerun was not performed; its portable workflow compiled and its aggregate artifacts were retained.
- Fresh `npm ci` repeatedly exceeded sandbox filesystem deadlines and is not recorded as a clean-install pass. The build used preinstalled package versions matching the lockfile. The GitHub workflow is configured to run `npm ci` on a clean runner.
- No new full-cohort browser verification was generated for the public package; the earlier aggregate full-cohort result is retained separately from the new public 20-vector test.

## 中文

公开网页构建、代码检查、数值复核、16水平QC、90天模拟和模型导出均已通过；LightGBM嵌套流程、冻结重拟合、跨院区评价及SHAP汇总结果也已用受限数据实际核查。未宣称重新运行全部七算法或完整场景分析。沙箱内全新依赖安装超时，未记为通过；干净环境安装由随附的GitHub自动工作流执行。
