# Ninety-day deterministic QC simulation

Run from the repository root:

```bash
python3 simulation/run_90day_qc_simulation.py
```

The script performs repeated locked-model inference for 16 QC levels over 90 simulated days. On days 66–72, locked outputs are replaced by the archived numerical outputs of a simulated uncontrolled model refit. Those outputs are stored in `fixtures/uncontrolled_refit_outputs.csv`; the script does not claim to reconstruct the original refit training history.

It recomputes 1,440 records, deviations, control statuses, threshold-call flips, and day-level detection, then compares the new log with `results/qc_90day_expected.csv`.

Expected result:

- 83 unaffected days in control;
- seven incident days detected (66–72);
- all 16 levels affected during the incident;
- maximum absolute deviation `0.9437863474` at displayed precision;
- two classification flips, QC04 and QC06;
- repeat-run maximum absolute deviation `0.0`.

This is a computer simulation and fault replay, not a live clinical monitoring record and not evidence of improved patient outcomes.

## 中文

本模拟每天重复冻结模型推断，并在第66–72天注入已归档的非受控重训练输出，重新计算全部1,440条QC记录及故障检出结果。故障输出是数值夹具，脚本不虚构原始重训练过程。预期为83个正常日和7个被检出故障日，不代表真实临床监测。
